# Document Chức Năng 05: WebRTC Audio & Video Call System (Cuộc Gọi Thoại & Video)

> **Tác giả**: Senior Fullstack Developer / Solutions Architect  
> **Dự án**: E-Community (BChat)  
> **Cập nhật gần nhất**: 2026-12-19  

---

## 1. Tổng Quan Chức Năng & Kiến Trúc (Overview & Architecture)

Hệ thống Cuộc gọi WebRTC cung cấp tính năng gọi thoại (Audio Call) và gọi video (Video Call) thời gian thực giữa 2 người dùng (Peer-to-Peer). Sử dụng kết hợp **PeerJS Server** (được tích hợp ngay trong Express App dưới đường dẫn `/peerjs`) để trao đổi Peer ID, **Socket.io** làm kênh truyền tín hiệu (Signaling Channel) cho luồng yêu cầu/chấp nhận/từ chối cuộc gọi, và **Twilio Network Traversal Service** để cấp phát thông tin TURN/STUN Server giúp vượt qua NAT/Firewall khắt khe.

```mermaid
graph TD
    Caller[Caller Client] -->|1. Get ICE Credentials| TwilioAPI[Twilio TURN/STUN Service]
    Caller -->|2. Register Peer| PeerJS[Express PeerJS Server (/peerjs)]
    Caller -->|3. Socket request_call| SocketServer[Socket.io Signaling]
    SocketServer -->|4. Emit incoming_call| Receiver[Receiver Client]
    Receiver -->|5. Socket accept_call| SocketServer
    SocketServer -->|6. Emit call_accepted| Caller
    Caller <==>|7. Peer-to-Peer Media Stream (P2P)| Receiver
```

---

## 2. Chi Tiết Kỹ Thuật Đã Triển Khai (Implemented Features & Tech Specs)

### 2.1 Backend Services & Signaling Endpoints

* **Express PeerJS Mounting (`backend/services/realtimeService.js`)**:
  * Tích hợp `ExpressPeerServer` dưới endpoint `/peerjs`.
  * Cho phép client đăng ký Peer ID ngẫu nhiên hoặc theo format quy định.

* **Twilio ICE Server Service (`backend/services/webrtcService.js`)**:
  * API Endpoint: `GET /api/webrtc/ice-servers`
  * Tự động tạo temporary TURN/STUN credentials qua Twilio SDK (`twilio.tokens.create()`), có **TTL cache 15 phút + in-flight deduplication** và timeout 4.5s (tự fallback về Google STUN mặc định nếu Twilio chậm/chưa cấu hình) giúp PeerJS khởi tạo gần như tức thì.
  * Giúp kết nối WebRTC duy trì ổn định ngay cả khi cả 2 client đều đứng sau Symmetric NAT / Router mạng di động 4G/5G.

* **Socket Signaling Events**:
  | Event Name | Direction | Payload | Mô Tả |
  | :--- | :--- | :--- | :--- |
  | `request_call` | Client -> Server -> Target | `{ receiverId, type, callerName, callerAvatar }` | Gửi lời mời cuộc gọi thoại / video (tự kiểm tra trạng thái chặn 2 chiều và trạng thái online qua `io.in(receiverId).fetchSockets()` tương thích Redis Adapter). |
  | `call_unavailable` | Server -> Caller | `{ receiverId, reason, message }` | Phản hồi ngay lập tức nếu người nhận đang offline hoặc hai bên đang chặn nhau. |
  | `incoming_call` | Server -> Receiver | Full call payload | Hiển thị Modal cuộc gọi đến toàn cục (`GlobalCallOverlay`) ở bất kỳ trang nào. |
  | `accept_call` | Receiver -> Server -> Caller | `{ callerId }` | Người nhận đồng ý nghe cuộc gọi. |
  | `call_accepted` | Server -> Caller | `{ callerId, receiverId }` | Người gọi khởi tạo kết nối P2P Media Stream qua PeerJS. |
  | `reject_call` | Receiver -> Server -> Caller | `{ callerId }` | Người nhận bấm từ chối cuộc gọi. |
  | `end_call` | Either -> Server -> Target | `{ toUserId }` | Dừng cuộc gọi và giải phóng camera/micro. |

### 2.2 Frontend Integration

* **Global WebRTC Provider (`frontend/src/contexts/WebRTCContext.tsx`) & Hook (`useWebRTC`)**:
  * Khởi tạo duy nhất 1 `Peer` instance cho toàn bộ phiên đăng nhập ngay tại `App.tsx`, tránh hủy/tạo lại khi chuyển trang (loại bỏ lỗi `unavailable-id`).
  * Tự động reconnect khi mất kết nối PeerJS, giới hạn thời gian chờ ICE (3.5s) và tự động fallback sang **Audio-only** nếu camera đang bị khóa bởi tab/ứng dụng khác (`NotReadableError`) khi test 2 tài khoản trên cùng 1 máy.
* **WebRTC Store (`frontend/src/stores/webrtcStore.ts`)**:
  * Quản lý trạng thái cuộc gọi: `localStream`, `remoteStream`, `receivingCall`, `isCalling`, `callAccepted`, `partnerName`, `partnerAvatar`, Mute/Unmute, Camera, Screen Sharing.
* **Global Call UI (`frontend/src/components/GlobalCallOverlay/` & `IncomingCallModal/`)**:
  * Nhận và trả lời cuộc gọi từ **mọi trang** (Trang chủ, Profile, Tin nhắn kể cả khi chưa mở khung chat).
  * Khung gọi nổi (có nút phóng to/thu nhỏ, bộ đếm thời gian, đồng bộ `srcObject` theo vòng đời mount của `<video>` và tách biệt `<audio>` cho Audio Call để chống vang tiếng đôi).

---

## 3. Hạn Chế, Lỗ Hổng & Thiếu Sót Hiện Tại (Limitations & Tech Debt)

> [!WARNING]
> Những điểm giới hạn cần khắc phục đối với tính năng WebRTC Call.

1. **Chưa Hỗ Trợ Cuộc Gọi Nhóm (Group Call / Mesh / SFU Limits)**:
   * **Hiện trạng**: Kiến trúc hiện tại chỉ là Peer-to-Peer 1-1 (Mesh P2P).
   * **Hạn chế**: Nếu mở rộng cuộc gọi nhóm trên 3-4 người, băng thông của từng client sẽ bị quá tải (mỗi client phải gửi video cho N-1 người còn lại).
   * **Giải pháp Senior**: Cần tích hợp Media Server dạng SFU (Selective Forwarding Unit) như **Mediasoup**, **Janus**, hoặc **LiveKit** nếu muốn làm cuộc gọi nhóm.

2. ~~**Chưa Có Xử Lý Timeout & Lưu Lịch Sử Cuộc Gọi (Call History / Missed Call)**~~ ✅ **ĐÃ HOÀN THIỆN:**
   * Server `realtimeService.js` duy trì cả `pendingCalls` Map (timer **40 giây** đồng bộ với client) và `activeCalls` Map (ghi nhận `startedAt` để tính thời lượng chính xác).
   * Tự động lưu tin nhắn hệ thống (`messageType: 'system'`) vào MongoDB `Message` và phát realtime `receiveMessage` cho cả 2 phía ở **đầy đủ 4 kịch bản**:
     * **Kết thúc sau khi đã nghe máy** (`end_call` hoặc `disconnect` giữa chừng): `📞 Cuộc gọi thoại đã kết thúc • X phút Y giây` / `📹 Cuộc gọi video đã kết thúc • ...`
     * **Người nhận từ chối** (`reject_call`): `📞 Cuộc gọi thoại bị từ chối` / `📹 Cuộc gọi video bị từ chối`
     * **Người gọi hủy trước khi bắt máy** (`end_call` / `disconnect` lúc đang đổ chuông): `📞 Cuộc gọi thoại đã bị hủy` + tạo thông báo `missed_call`
     * **Quá 40 giây không trả lời**: `📞 Cuộc gọi thoại nhỡ` / `📹 Cuộc gọi video nhỡ` + tạo thông báo `missed_call`
   * Giao diện khung chat hiển thị bong bóng lịch sử cuộc gọi kèm giờ gọi (`HH:mm`), và giao diện Header hiển thị thông báo cuộc gọi nhỡ (bấm vào mở thẳng khung chat với người gọi).

3. ~~**Chưa Có Tính Năng Chia Sẻ Màn Hình (Screen Sharing)**~~ ✅ **ĐÃ HOÀN THIỆN (Task 3.4):**
   * Sử dụng `navigator.mediaDevices.getDisplayMedia()` + `RTCRtpSender.replaceTrack()` chuyển đổi mượt giữa Camera và Màn hình **không ngắt kết nối P2P**.
   * Bắt sự kiện `screenTrack.onended` để tự khôi phục Camera khi người dùng bấm "Stop sharing" trên thanh trình duyệt.
   * Signaling `screen_share_started` / `screen_share_stopped` giúp giao diện người xem tự bật chế độ `object-fit: contain` và hiện badge *"Đang chia sẻ màn hình"*.

4. **Quản Lý Băng Thông & Tự Động Điều Chỉnh Chất Lượng (Adaptive Bitrate)**:
   * Khi đường truyền mạng yếu, cuộc gọi dễ bị giật giật hoặc mất kết nối mà chưa có cơ chế giảm resolution video hoặc chuyển tự động sang Audio-only mode.

---

## 4. Kế Hoạch Cải Tiến & Roadmap (Senior Dev Recommendations)

- [ ] **Task 1**: Thêm Timer Timeout 40 giây cho `request_call`. Tự động phát sinh Notification "Cuộc gọi nhỡ".
- [ ] **Task 2**: Thêm tính năng Chia sẻ màn hình (Screen Sharing) sử dụng `navigator.mediaDevices.getDisplayMedia()`.
- [ ] **Task 3**: Thêm tính năng Chuyển đổi linh hoạt giữa Audio Call và Video Call trong lúc đang gọi.
- [ ] **Task 4**: Nghiên cứu tích hợp SFU Server (LiveKit / Mediasoup) hỗ trợ gọi video nhóm đa điểm.
