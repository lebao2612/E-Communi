import { useRef, useState, useMemo } from 'react';
import images from '../../assets/images';
import './message.scss';
import { useMessageLogic } from '../../scripts/message';
import { useWebRTC } from '../../hooks/useWebRTC';
import { usePresenceStore } from '../../stores/presenceStore';
import MessageBubble from './components/MessageBubble';
import ChatComposer from './components/ChatComposer';

const Message = () => {
  const {
    currentUser,
    messages,
    inputText,
    userChoosen,
    handleChooseFriend,
    handleSendMessage,
    handleSearchFriend,
    handleAvaClick,
    friendSearch,
    filterFriends,
    isLoadingOlderMessages,
    hasMoreMessages,
    handleChatScroll,
    chatContainerRef,
    chatEndRef,
    pendingFiles,
    isUploadingFiles,
    uploadError,
    handleFileSelect,
    handleRemovePendingFile,
    isFriendTyping,
    handleInputTextChange,
    replyingToMessage,
    setReplyingToMessage,
    handleReactMessage,
    handleUnsendMessage,
    isRecordingVoice,
    recordingSeconds,
    startVoiceRecording,
    cancelVoiceRecording,
    sendVoiceRecording,
  } = useMessageLogic();

  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [openReactMsgId, setOpenReactMsgId] = useState<string | null>(null);

  const { isCalling, callAccepted, callStatusMessage, callUser } = useWebRTC();
  const onlineUserIds = usePresenceStore((state) => state.onlineUserIds);

  const lastMyMessageId = useMemo(() => {
    if (!currentUser?._id) return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.user1 === currentUser._id && m.messageType !== 'system' && m._id) {
        return m._id;
      }
    }
    return null;
  }, [messages, currentUser?._id]);

  return (
    <div className="messagePage">
      <div className="messageList">
        <div className="messageHeader">
          <div className="messageTitle">
            <h2>Tin nhắn</h2>
          </div>
          <div className="inputSearch">
            <i className="fa-solid fa-magnifying-glass"></i>
            <input
              type="text"
              className="searchMess"
              placeholder="Tìm kiếm cuộc trò chuyện..."
              onChange={handleSearchFriend}
              value={friendSearch}
            />
          </div>
        </div>

        <div className="listFriendMessage">
          {filterFriends.map((friend) => (
            <div
              className={`friendMessage ${userChoosen?._id === friend._id ? 'choosenFriend' : ''}`}
              key={friend._id}
              onClick={() => handleChooseFriend(friend)}
            >
              <div className="friendInfo">
                <img
                  src={friend.avatar || images.avaFriend}
                  className="friend_ava"
                  alt="FriendAva"
                />
                <div className="friendDetails">
                  <p className="friendName">{friend.fullname}</p>
                  <p className="onlineStatus">
                    {onlineUserIds.has(friend._id) ? 'Đang hoạt động' : 'Không hoạt động'}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {userChoosen && (
        <div className="messageContent">
          <div className="headerMessage">
            <div className="friendInfo" onClick={() => handleAvaClick(userChoosen)}>
              <img
                src={userChoosen.avatar || images.avaFriend}
                alt="avaFriend"
                className="avaFriend"
              />
              <div className="friendDetails">
                <p className="nameFriend">{userChoosen.fullname}</p>
                {isFriendTyping ? (
                  <p className="typingStatus">Đang nhập tin nhắn...</p>
                ) : onlineUserIds.has(userChoosen._id) ? (
                  <p className="onlineStatus">Đang hoạt động</p>
                ) : (
                  <p className="onlineStatus">Không hoạt động</p>
                )}
              </div>
            </div>

            <div className="actions">
              <i
                className="fa-solid fa-phone"
                onClick={() => void callUser(userChoosen, 'audio')}
                title="Gọi thoại"
              ></i>
              <i
                className="fa-solid fa-video"
                onClick={() => void callUser(userChoosen, 'video')}
                title="Gọi video"
              ></i>
              <i
                className="fa-solid fa-user"
                onClick={() => handleAvaClick(userChoosen)}
                title="Xem trang cá nhân"
              ></i>
            </div>
          </div>

          {callStatusMessage && !callAccepted && !isCalling && (
            <div className="callBanner statusNotice">
              <p>
                <i className="fa-solid fa-circle-info"></i> {callStatusMessage}
              </p>
            </div>
          )}

          <div className="chatMessgae" ref={chatContainerRef} onScroll={handleChatScroll}>
            {isLoadingOlderMessages && (
              <p className="chatHistoryState">Đang tải tin nhắn cũ hơn...</p>
            )}
            {!isLoadingOlderMessages && !hasMoreMessages && messages.length > 0 && (
              <p className="chatHistoryState">Bạn đã xem đến đầu cuộc trò chuyện.</p>
            )}
            {messages.map((message) => {
              if (message.messageType === 'system') {
                const timeLabel = message.sentAt
                  ? new Date(message.sentAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : null;
                return (
                  <div className="systemMessage" key={message._id}>
                    <span>{message.content}</span>
                    {timeLabel && <small className="systemMessageTime">{timeLabel}</small>}
                  </div>
                );
              }

              const isMine = message.user1 === currentUser?._id;
              const showReadReceipt =
                isMine && Boolean(message._id && message._id === lastMyMessageId);

              const bubbleNode = (
                <MessageBubble
                  message={message}
                  isMine={isMine}
                  currentUserId={currentUser?._id}
                  partnerFullname={userChoosen.fullname}
                  openReactMsgId={openReactMsgId}
                  onSetOpenReactMsgId={setOpenReactMsgId}
                  onReact={handleReactMessage}
                  onReply={(msg) => {
                    setReplyingToMessage(msg);
                    chatInputRef.current?.focus();
                  }}
                  onUnsend={handleUnsendMessage}
                  onOpenImageLightbox={setLightboxImageUrl}
                />
              );

              return isMine ? (
                <div className="meSendColumn" key={message._id}>
                  <div className="meSendWrapper">{bubbleNode}</div>
                  {showReadReceipt && (
                    <span className={`readReceiptStatus ${message.isRead ? 'isRead' : ''}`}>
                      <i
                        className={`fa-solid ${message.isRead ? 'fa-check-double' : 'fa-check'}`}
                        aria-hidden="true"
                      />
                      {message.isRead ? 'Đã xem' : 'Đã gửi'}
                    </span>
                  )}
                </div>
              ) : (
                <div className="friendSend" key={message._id}>
                  <img
                    src={userChoosen.avatar || images.avaFriend}
                    alt="avaFriend"
                    className="avaMess"
                  />
                  {bubbleNode}
                </div>
              );
            })}

            {isFriendTyping && (
              <div className="friendSend typingIndicatorRow">
                <img
                  src={userChoosen.avatar || images.avaFriend}
                  alt="avaFriend"
                  className="avaMess"
                />
                <div className="typingBubble" aria-label="Đang nhập tin nhắn">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <ChatComposer
            currentUserId={currentUser?._id}
            partnerFullname={userChoosen.fullname}
            inputText={inputText}
            uploadError={uploadError}
            pendingFiles={pendingFiles}
            isUploadingFiles={isUploadingFiles}
            replyingToMessage={replyingToMessage}
            isRecordingVoice={isRecordingVoice}
            recordingSeconds={recordingSeconds}
            chatInputRef={chatInputRef}
            fileInputRef={fileInputRef}
            onInputChange={handleInputTextChange}
            onSendMessage={handleSendMessage}
            onFileSelect={handleFileSelect}
            onRemovePendingFile={handleRemovePendingFile}
            onCancelReply={() => setReplyingToMessage(null)}
            onStartVoice={startVoiceRecording}
            onCancelVoice={cancelVoiceRecording}
            onSendVoice={sendVoiceRecording}
          />
        </div>
      )}

      {lightboxImageUrl && (
        <div className="chatLightboxOverlay" onClick={() => setLightboxImageUrl(null)}>
          <button
            type="button"
            className="chatLightboxClose"
            onClick={() => setLightboxImageUrl(null)}
            aria-label="Đóng ảnh"
          >
            ×
          </button>
          <img
            src={lightboxImageUrl}
            alt="Xem ảnh phóng to"
            className="chatLightboxImg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default Message;
