# Document Chức Năng 01: Auth & User Management (Xác Thực & Quản Lý Người Dùng)

> **Tác giả**: Senior Fullstack Developer / Solutions Architect  
> **Dự án**: E-Community (BChat) - Mạng Xã Hội & Trò Chuyện Trực Tuyến  
> **Cập nhật gần nhất**: 2026-11-16  
> **Trạng thái**: 🟢 **Hoàn thiện 100% (Hoàn thành trọn vẹn toàn bộ Nhóm 1: Tasks 1.1 đến 1.4)**  
> **Môi trường hoạt động**: Localhost, Vercel Production, Render Cloud Production  

---

## 1. Tổng Quan Kiến Trúc Phân Hệ Auth (System Architecture Overview)

Phân hệ **Auth & User Management** là xương sống bảo mật của toàn bộ nền tảng BChat. Hệ thống được thiết kế theo các tiêu chuẩn kỹ thuật an ninh hiện đại nhất dành cho Single-Page Application (SPA) đa miền (Cross-Origin giữa Frontend Vercel và Backend Render):

1. **Dual JWT Token với httpOnly Cookie**:
   - `accessToken` (ngắn hạn - 15 phút) lưu tại bộ nhớ Frontend (Memory State).
   - `refreshToken` (dài hạn - 7 ngày) lưu an toàn tuyệt đối trong `httpOnly, Secure, SameSite=None` Cookie, triệt tiêu 100% nguy cơ tấn công đánh cắp phiên qua mã độc XSS.
2. **Refresh Token Rotation & Token Reuse Detection**:
   - Mỗi lần gia hạn phiên đều thu hồi token cũ và sinh token mới.
   - Nếu phát hiện token cũ bị kẻ gian dùng lại, hệ thống lập tức thu hồi toàn bộ phiên đăng nhập của người dùng.
3. **Đăng nhập Google OAuth 2.0 (Google Identity Services)**:
   - Đã xuất bản chính thức **In Production** trên Google Cloud Platform.
   - Phân luồng thông minh: **TH1** (Tài khoản đã có $\rightarrow$ Đăng nhập ngay) và **TH2** (Người dùng mới $\rightarrow$ Form chọn Username độc nhất và Bio $\rightarrow$ Tạo tài khoản).
4. **Xác thực Email OTP Kích Hoạt Tài Khoản (Task 1.4)**:
   - Gửi mã OTP 6 số qua **Resend HTTPS API (Port 443)** siêu tốc, không bị chặn bởi tường lửa đám mây.
   - Băm mã OTP bằng `bcryptjs` (salt 10), tự hủy sau 10 phút qua **MongoDB TTL Index**.
   - Tự động đăng nhập vào thẳng Feed ngay khi kích hoạt thành công.
5. **Thao tác Follow/Unfollow Nguyên Tử (Atomic Operations)**:
   - Sử dụng `$addToSet` và `$pull` triệt tiêu lỗi Race Condition khi người dùng bấm đúp hoặc mạng lag.
   - Chặn người dùng tự follow chính mình ngay tại tầng nghiệp vụ.
6. **Bảo vệ Hệ Thống với Rate Limiting & Trust Proxy**:
   - `authLimiter`: Chặn brute-force đăng nhập/đăng ký (10 req / 15m).
   - `otpLimiter`: Chặn spam gửi mã email (5 req / 15m).
   - Cấu hình `app.set('trust proxy', 1)` tương thích chuẩn xác với Reverse Proxy trên Render Cloud.

---

## 2. Sơ Đồ Trình Tự Các Luồng Xác Thực (Sequence Diagrams)

### 2.1 Luồng Đăng Ký Tài Khoản & Kích Hoạt Email OTP (Task 1.4)

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng
    participant FE as React Frontend (RegisterPage)
    participant Limiter as Rate Limiter (authLimiter)
    participant AuthAPI as Express Controller & Service
    participant DB as MongoDB (User & Otp Collections)
    participant Resend as Resend HTTPS API (Port 443)

    User->>FE: Điền form (username, fullname, email, password)
    FE->>Limiter: POST /api/users/register
    Limiter->>AuthAPI: Cho phép request
    AuthAPI->>DB: Kiểm tra trùng lặp email / username
    AuthAPI->>DB: Tạo User (isEmailVerified = false, bcrypt password)
    AuthAPI->>AuthAPI: Sinh OTP 6 số ngẫu nhiên & hash bcrypt
    AuthAPI->>DB: Lưu Otp { email, type: 'VERIFY_EMAIL', TTL: 600s }
    AuthAPI->>Resend: POST https://api.resend.com/emails
    Resend-->>User: Gửi email chứa mã OTP kích hoạt
    AuthAPI-->>FE: Trả về { requireEmailVerification: true, email }
    FE->>FE: Chuyển sang màn hình nhập OTP & Đếm ngược 60s
    
    User->>FE: Nhập mã OTP 6 số
    FE->>AuthAPI: POST /api/users/verify-email { email, otp }
    AuthAPI->>DB: So khớp bcrypt với Otp trong DB
    AuthAPI->>DB: Cập nhật user.isEmailVerified = true
    AuthAPI->>DB: Otp.deleteMany({ email, type: 'VERIFY_EMAIL' })
    AuthAPI->>AuthAPI: Cấp accessToken & refreshToken mới
    AuthAPI->>DB: Lưu refreshToken vào User
    AuthAPI-->>FE: Set Cookie httpOnly refreshToken + Trả về accessToken & user
    FE->>FE: Lưu accessToken, markLoggedIn()
    FE->>User: Điều hướng vào thẳng Trang chủ Feed (/)
```

---

### 2.2 Luồng Đăng Nhập Google OAuth 2.0 (TH1 & TH2) (Task 1.3)

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng
    participant FE as React Frontend (GoogleLoginButton)
    participant Google as Google Identity Services (GIS)
    participant AuthAPI as Backend (/api/users/google-login)
    participant GoogleAPI as Google TokenInfo Endpoint
    participant DB as MongoDB (User Collection)

    User->>FE: Bấm "Tiếp tục với Google"
    FE->>Google: Mở popup xác thực tài khoản Google
    User->>Google: Chọn tài khoản Gmail & Cấp quyền
    Google-->>FE: Trả về Google ID Token (credential)
    FE->>AuthAPI: POST /api/users/google-login { idToken }
    AuthAPI->>GoogleAPI: GET https://oauth2.googleapis.com/tokeninfo?id_token=...
    GoogleAPI-->>AuthAPI: Trả về { email, name, picture, sub, aud }
    AuthAPI->>AuthAPI: Kiểm tra aud === process.env.GOOGLE_CLIENT_ID
    AuthAPI->>DB: Tìm user theo email

    alt TH1: Email đã tồn tại trong hệ thống
        AuthAPI->>DB: Liên kết googleId & Cập nhật avatar nếu thiếu
        AuthAPI->>AuthAPI: Cấp accessToken & refreshToken
        AuthAPI-->>FE: Set-Cookie refreshToken + Trả về { isNewUser: false, accessToken, user }
        FE->>User: Vào thẳng Trang chủ (/)
    else TH2: Email chưa từng đăng ký tài khoản
        AuthAPI->>AuthAPI: Ký googleSetupToken (JWT hạn 15m, purpose: 'GOOGLE_SETUP')
        AuthAPI-->>FE: Trả về { isNewUser: true, googleSetupToken, defaultInfo }
        FE->>FE: Mở modal GoogleCompleteModal (chọn username, bio)
        User->>FE: Nhập username mong muốn & bấm "Hoàn tất"
        FE->>AuthAPI: POST /api/users/google-complete { googleSetupToken, username, ... }
        AuthAPI->>DB: Tạo User mới (isEmailVerified = true, authProvider: 'google')
        AuthAPI->>AuthAPI: Cấp accessToken & refreshToken
        AuthAPI-->>FE: Set-Cookie refreshToken + Trả về { accessToken, user }
        FE->>User: Vào thẳng Trang chủ (/)
    end
```

---

### 2.3 Luồng Refresh Token Rotation & Chống Tấn Công Phát Lại (Task 1.1)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Axios Interceptor (Trình duyệt)
    participant AuthAPI as Backend (/api/users/refresh-token)
    participant DB as MongoDB (User Collection)

    Note over FE,AuthAPI: Khi accessToken hết hạn (lỗi 401 trên API được bảo vệ)
    FE->>AuthAPI: POST /api/users/refresh-token (Tự đính kèm Cookie refreshToken)
    AuthAPI->>AuthAPI: jwt.verify(refreshToken, REFRESH_TOKEN_SECRET)
    AuthAPI->>DB: Tìm user theo payload.userId

    alt Token hợp lệ và trùng khớp user.refreshToken
        AuthAPI->>AuthAPI: Sinh accessToken mới & newRefreshToken mới (Rotation)
        AuthAPI->>DB: user.refreshToken = newRefreshToken; await user.save()
        AuthAPI-->>FE: res.cookie('refreshToken', newRefreshToken) + { accessToken }
        FE->>FE: Cập nhật accessToken trong bộ nhớ & Retry request ban đầu
    else Token cũ bị dùng lại (Token Reuse / Stolen Token)
        AuthAPI->>DB: user.refreshToken = null (Thu hồi toàn bộ phiên)
        AuthAPI-->>FE: Xóa cookie refreshToken + Lỗi 403 Forbidden
        FE->>FE: Bắn sự kiện auth:logout, xóa state, chuyển hướng về /login
    end
```

---

## 3. Danh Mục Chi Tiết Toàn Bộ API Endpoints (Phân Hệ Auth & User)

| STT | Phương thức | Đường dẫn API | Middleware Kiểm Soát | Payload Đầu Vào | Dữ Liệu Trả Về |
| :---: | :---: | :--- | :---: | :--- | :--- |
| 1 | `POST` | `/api/users/register` | `authLimiter`, `validateRegisterBody` | `{ username, fullname, email, password, confirmPassword }` | `{ message, requireEmailVerification: true, email }` |
| 2 | `POST` | `/api/users/verify-email` | `otpLimiter` | `{ email, otp }` | `{ message, accessToken, user }` + Set-Cookie `refreshToken` |
| 3 | `POST` | `/api/users/resend-verification-otp` | `otpLimiter` | `{ email }` | `{ message, email }` |
| 4 | `POST` | `/api/users/login` | `authLimiter`, `validateLoginBody` | `{ username, password }` | `{ accessToken, user }` + Set-Cookie `refreshToken` |
| 5 | `POST` | `/api/users/google-login` | `authLimiter` | `{ idToken }` | TH1: `{ isNewUser: false, accessToken, user }`<br>TH2: `{ isNewUser: true, googleSetupToken, defaultInfo }` |
| 6 | `POST` | `/api/users/google-complete` | `authLimiter` | `{ googleSetupToken, username, fullname, bio }` | `{ message, accessToken, user }` + Set-Cookie `refreshToken` |
| 7 | `POST` | `/api/users/refresh-token` | `validateRefreshTokenBody` | Tự động đọc từ `req.cookies.refreshToken` | `{ accessToken }` + Set-Cookie `newRefreshToken` |
| 8 | `POST` | `/api/users/logout` | Không | Không | Xóa cookie `refreshToken`, set `user.refreshToken = null` |
| 9 | `POST` | `/api/users/forgot-password` | `otpLimiter`, `validateForgotPasswordBody` | `{ identifier }` (email hoặc username) | `{ message, email, maskedEmail }` |
| 10 | `POST` | `/api/users/verify-otp` | `validateVerifyOtpBody` | `{ email, otp }` | `{ message, resetToken }` (JWT hạn 10m) |
| 11 | `POST` | `/api/users/reset-password` | `validateResetPasswordBody` | `{ email, resetToken, newPassword, confirmPassword }` | `{ message }` (Đổi mật khẩu & thu hồi mọi session cũ) |
| 12 | `GET` | `/api/users/me` | `authMiddleware` | Bearer Token qua Header Authorization | Thông tin chi tiết user đang đăng nhập |
| 13 | `PATCH` / `PUT` | `/api/users/me` | `authMiddleware`, `validateUpdateUserBody` | `{ fullname, bio, avatar, coverImage, socialLinks }` | User sau khi cập nhật |
| 14 | `POST` | `/api/users/follow/:id` | `authMiddleware`, `validateUserIdParam` | `:id` của người cần follow | Cập nhật nguyên tử `$addToSet` (Không trùng lặp ID) |
| 15 | `POST` | `/api/users/unfollow/:id` | `authMiddleware`, `validateUserIdParam` | `:id` của người cần bỏ follow | Cập nhật nguyên tử `$pull` |
| 16 | `GET` | `/api/users/followers/:id` | `validateUserIdParam` | `:id` | Danh sách người theo dõi |
| 17 | `GET` | `/api/users/following/:id` | `validateUserIdParam` | `:id` | Danh sách đang theo dõi |
| 18 | `GET` | `/api/users/:username` | `validateUsernameParam` | `:username` | Thông tin trang cá nhân công khai |

---

## 4. Mô Hình Dữ Liệu Chi Tiết (Data Models)

### 4.1 Schema Người Dùng (`User.js`)
```javascript
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, index: true },
  fullname: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  googleId: { type: String, sparse: true, unique: true },
  authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
  isEmailVerified: { type: Boolean, default: false },
  refreshToken: { type: String },
  avatar: { type: String, default: "https://cdn-icons-png.flaticon.com/512/149/149071.png" },
  coverImage: { type: String, default: "https://cdn-icons-png.flaticon.com/512/149/149071.png" },
  bio: { type: String, default: "" },
  socialLinks: { type: Array, default: [] },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
});
```

### 4.2 Schema Mã Xác Thực OTP (`Otp.js`)
```javascript
const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  otp: { type: String, required: true }, // Luôn được băm bằng bcrypt, không bao giờ lưu plain text
  type: { type: String, enum: ['FORGOT_PASSWORD', 'VERIFY_EMAIL'], default: 'FORGOT_PASSWORD' },
  createdAt: { type: Date, default: Date.now, expires: 600 }, // MongoDB TTL Index: tự hủy sau 10 phút
});
```

---

## 5. Cấu Hình Triển Khai Thực Tế (Cloud Production Configurations)

### 5.1 Cấu hình Backend trên Render
* **Biến môi trường (`Environment Variables`):**
  * `MONGO_URI`: Kết nối cụm MongoDB Atlas Replica Set.
  * `PORT`: Cổng dịch vụ (Render mặc định cấp phát động).
  * `ACCESS_TOKEN_SECRET` / `REFRESH_TOKEN_SECRET`: Khóa bí mật JWT 256-bit.
  * `RESEND_API_KEY`: API Key gửi mail port 443 HTTPS.
  * `GOOGLE_CLIENT_ID`: `877869706102-thcbfu55l384jmpb2tc75abc73mn0vuj.apps.googleusercontent.com`
  * `FE_URL`: `https://ecommunity-frontend.vercel.app`
* **Cấu hình Reverse Proxy & Cookie:**
  * `app.set('trust proxy', 1)`: Bắt buộc để Rate Limiter nhận diện IP người dùng qua header `X-Forwarded-For`.
  * Cookie Options: `httpOnly: true`, `secure: true`, `sameSite: 'none'` (hỗ trợ lưu cookie xuyên domain giữa Vercel và Render).

### 5.2 Cấu hình Frontend trên Vercel
* **Biến môi trường (`Environment Variables`):**
  * `REACT_APP_API_URL`: `https://ecommunity-backend.onrender.com`
  * `REACT_APP_REALTIME_URL`: `https://ecommunity-backend.onrender.com`
  * `REACT_APP_GOOGLE_CLIENT_ID`: Đặt ở dạng **`Type: Config`** (theo đúng quy chuẩn bảo mật mới nhất của Vercel đối với tiền tố `REACT_APP_`).
* **Google Identity Services (GIS):**
  * Script nhúng tại `frontend/index.html`:
    `<script src="https://accounts.google.com/gsi/client" async defer></script>`
  * Nguồn gốc JavaScript được ủy quyền (Authorized Origins) trên Google Cloud:
    - `http://localhost:3000`
    - `http://localhost:5173`
    - `https://ecommunity-frontend.vercel.app`
  * Trạng thái xuất bản (Publishing Status): **`In production`** (mở cửa cho mọi tài khoản Google).

---

## 6. Tổng Kết Tiến Độ Thực Hiện Nhóm 1

- [x] **Task 1.1:** Refresh Token Rotation & httpOnly Cookie & Token Reuse Detection ✅
- [x] **Task 1.2:** Tối ưu Follow/Unfollow Atomic & Anti-Race Condition bằng `$addToSet` ✅
- [x] **Task 1.3:** Tích hợp Đăng nhập Google OAuth 2.0 (Xử lý TH1 vào thẳng & TH2 chọn Username) ✅
- [x] **Task 1.4:** Xác thực Email OTP khi đăng ký mới & Tự động kích hoạt đăng nhập ✅

---

## 7. Cập Nhật Phase 16 — Multi-Device Sessions & Quản Lý Thiết Bị (Task A1, 2026-12-31)

- **Mô hình phiên đa thiết bị (`User.sessions[]`)**: Thay vì lưu 1 chuỗi `refreshToken` duy nhất (gây đá văng thiết bị cũ khi đăng nhập máy thứ hai), mỗi lần đăng nhập (Local / Google OAuth / Verify Email) tạo 1 phiên độc lập có `sessionId` (UUID), `tokenHash` (SHA-256 của Refresh Token), `deviceName` (tự phân tích từ `User-Agent`), `ip`, `createdAt`, `lastActiveAt` và `expiresAt` (7 ngày), giới hạn tối đa `10` thiết bị hoạt động song song (tự dọn phiên hết hạn/cũ nhất).
- **JWT & Token Rotation theo từng phiên**: `backend/utils/jwt.js` gắn `sessionId` và `jwtid` (`jti` UUID) vào cả Access Token và Refresh Token — đảm bảo mỗi lần rotate sinh ra token duy nhất kể cả trong cùng 1 giây, và Reuse Detection chỉ thu hồi đúng phiên bị lộ mà không ảnh hưởng các thiết bị lành mạnh khác.

---

## 8. Cập Nhật Phase 18 — Tài Khoản Riêng Tư, 2FA TOTP & Tự Xóa Tài Khoản (Task C3, 2026-12-31)

- **Tài khoản riêng tư (`isPrivateAccount` + `followRequests[]`)**:
  - `PATCH /api/users/privacy` bật/tắt chế độ riêng tư (tắt riêng tư tự động duyệt toàn bộ yêu cầu đang chờ).
  - `GET /api/users/follow-requests`, `POST /api/users/follow-requests/:requesterId/accept|reject` quản lý yêu cầu theo dõi kèm thông báo `follow_request` / `follow_accepted`.
  - Bài viết và Story 24h của tài khoản riêng tư bị ẩn khỏi người chưa theo dõi.
- **Xác thực 2 lớp 2FA (TOTP RFC 6238 — 0 npm dependency)**:
  - `backend/utils/totpUtils.js` triển khai Base32, HMAC-SHA1 TOTP và mã hóa AES-256-GCM (`TWO_FACTOR_ENCRYPTION_KEY` tùy chọn).
  - API: `POST /api/users/2fa/setup`, `POST /api/users/2fa/verify-enable` (trả 8 mã khôi phục bcrypt), `POST /api/users/2fa/disable`, và `POST /api/users/login/2fa` (loại trừ khỏi Axios 401 refresh retry).
- **Tự xóa tài khoản (`DELETE /api/users/me`)**:
  - Yêu cầu chuỗi xác nhận `XOA TAI KHOAN` + mật khẩu (tài khoản local), thu hồi phiên, ngắt Socket.IO, dọn sạch dữ liệu DB và Cloudinary.
- **Thu hồi phiên tức thì (HTTP + Socket.IO)**: `backend/services/auth/sessionRevocationCache.js` lưu cache TTL `16 phút` các `sessionId` bị thu hồi → `authMiddleware` lập tức từ chối bằng `401 SESSION_REVOKED`, đồng thời `realtimeService.forceDisconnectSession(sessionId)` ngắt phòng socket `session:<id>` và đẩy sự kiện `session_revoked` đưa thiết bị đó về `/login`.
- **API quản lý thiết bị**:
  - `GET /api/users/sessions`: liệt kê danh sách phiên đang hoạt động (đánh dấu `isCurrent`, tuyệt đối không lộ `tokenHash`).
  - `DELETE /api/users/sessions/:sessionId`: đăng xuất từ xa 1 thiết bị cụ thể.
  - `DELETE /api/users/sessions`: đăng xuất tất cả thiết bị khác (giữ lại thiết bị hiện tại).
- **Frontend UI**: Component `frontend/src/pages/SettingPage/ActiveSessionsPanel.tsx` tích hợp ngay trong trang `/setting` với badge **"Thiết bị này"** và nút đăng xuất từng máy / tất cả máy khác.

> 🏆 **Phân hệ 01: Auth & User Management đã hoàn thiện chuẩn Multi-Device Production!**
