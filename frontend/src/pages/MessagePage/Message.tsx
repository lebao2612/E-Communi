import { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import images from '../../assets/images';
import './message.scss';
import { useMessageLogic } from '../../scripts/message';
import { useMessageEditAndPin } from '../../scripts/message/useMessageEditAndPin';
import { useWebRTC } from '../../hooks/useWebRTC';
import { usePresenceStore } from '../../stores/presenceStore';
import { useMessageStore } from '../../stores/messageStore';
import MessageBubble from './components/MessageBubble';
import ChatComposer from './components/ChatComposer';
import ConversationSidebar from './components/ConversationSidebar';
import CreateGroupModal from './components/CreateGroupModal';
import GroupInfoModal from './components/GroupInfoModal';
import ChatSearchBar from './components/ChatSearchBar';
import SharedMediaDrawer from './components/SharedMediaDrawer';
import PinnedMessagesBanner from './components/PinnedMessagesBanner';
import { useLinkPreview } from '../../components/LinkPreview/useLinkPreview';
import { toast } from '../../stores/toastStore';

const Message = () => {
  const {
    currentUser,
    allUsers,
    conversations,
    selectedFriendId,
    selectedGroupId,
    activeGroup,
    messages,
    groupMessages,
    inputText,
    setInputText,
    userChoosen,
    handleChooseFriend,
    handleChooseGroup,
    handleSendMessage,
    handleSearchFriend,
    handleAvaClick,
    friendSearch,
    isLoadingOlderMessages,
    hasMoreMessages,
    isLoadingOlderGroup,
    hasMoreGroupMessages,
    handleChatScroll,
    chatContainerRef,
    chatEndRef,
    pendingFiles,
    isUploadingFiles,
    uploadError,
    handleFileSelect,
    handleRemovePendingFile,
    isFriendTyping,
    groupTypingNames,
    handleInputTextChange,
    replyingToMessage,
    setReplyingToMessage,
    handleReactMessage,
    handleUnsendMessage,
    handleReactGroupMessage,
    handleUnsendGroupMessage,
    handleCreateGroup,
    handleRenameGroup,
    handleAddGroupMembers,
    handleRemoveOrLeaveGroup,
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
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [isSharedDrawerOpen, setIsSharedDrawerOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const navigate = useNavigate();
  const setSelectedFriendId = useMessageStore((state) => state.setSelectedFriendId);
  const setSelectedGroupId = useMessageStore((state) => state.setSelectedGroupId);
  const { isCalling, callAccepted, callStatusMessage, callUser } = useWebRTC();
  const onlineUserIds = usePresenceStore((state) => state.onlineUserIds);

  const isGroupMode = Boolean(activeGroup && selectedGroupId);
  const hasActiveChat = Boolean(userChoosen || activeGroup);
  const activeTargetId = isGroupMode ? selectedGroupId : userChoosen?._id || null;

  const {
    editingMessage,
    startEditingMessage,
    cancelEditingMessage,
    submitEditedMessage,
    pinnedMessages,
    pinnedIdSet,
    handleTogglePinMessage,
    handleUnpinById,
  } = useMessageEditAndPin({
    isGroupMode,
    targetId: activeTargetId,
    setInputText,
    setReplyingToMessage,
  });

  const {
    preview: chatLinkPreview,
    dismissCurrent: dismissChatLinkPreview,
    resetPreview: resetChatLinkPreview,
  } = useLinkPreview(inputText, hasActiveChat && !editingMessage && pendingFiles.length === 0);

  const handleJumpToMessage = (messageId: string) => {
    const container = chatContainerRef.current;
    const el = container?.querySelector(`[data-message-id="${messageId}"]`) as HTMLElement | null;
    if (!el) {
      toast.info('Tin nhắn nằm ở lịch sử cũ hơn — hãy cuộn lên trên để tải thêm rồi bấm lại.');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedMsgId(null), 2200);
  };

  const handleBackToList = () => {
    setSelectedFriendId(null);
    setSelectedGroupId(null);
    navigate('/message', { replace: true });
  };
  const activeMessages = isGroupMode ? groupMessages : messages;
  const activeIsLoadingOlder = isGroupMode ? isLoadingOlderGroup : isLoadingOlderMessages;
  const activeHasMore = isGroupMode ? hasMoreGroupMessages : hasMoreMessages;

  const lastMyMessageId = useMemo(() => {
    if (isGroupMode || !currentUser?._id) return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.user1 === currentUser._id && m.messageType !== 'system' && m._id) {
        return m._id;
      }
    }
    return null;
  }, [isGroupMode, messages, currentUser?._id]);

  const groupParticipantMap = useMemo(() => {
    const map = new Map<string, { fullname: string; avatar?: string }>();
    (activeGroup?.participants || []).forEach((p) => {
      map.set(p._id, { fullname: p.fullname, avatar: p.avatar });
    });
    return map;
  }, [activeGroup?.participants]);

  return (
    <div className={`messagePage ${hasActiveChat ? 'hasActiveChat' : ''}`}>
      <ConversationSidebar
        currentUserId={currentUser?._id}
        conversations={conversations}
        allUsers={allUsers}
        selectedFriendId={selectedFriendId}
        selectedGroupId={selectedGroupId}
        searchValue={friendSearch}
        onlineUserIds={onlineUserIds}
        onSearchChange={handleSearchFriend}
        onSelectFriend={handleChooseFriend}
        onSelectGroup={(groupId) => void handleChooseGroup(groupId)}
        onOpenCreateGroup={() => setIsCreateGroupOpen(true)}
      />

      {!hasActiveChat && (
        <div className="messageEmptyPane">
          <div className="emptyPaneInner">
            <div className="emptyPaneIcon">
              <i className="fa-regular fa-comments" aria-hidden="true" />
            </div>
            <h3>Tin nhắn BChat</h3>
            <p>
              Chọn một cuộc trò chuyện bên trái hoặc tạo nhóm mới để nhắn tin, gửi ảnh, tin thoại và
              gọi video HD.
            </p>
            <button
              type="button"
              className="emptyPaneCta"
              onClick={() => setIsCreateGroupOpen(true)}
            >
              <i className="fa-solid fa-users-line" aria-hidden="true" />
              <span>Tạo nhóm trò chuyện</span>
            </button>
          </div>
        </div>
      )}

      {hasActiveChat && (
        <div className="messageContent">
          <div className="headerMessage">
            <button
              type="button"
              className="mobileChatBackBtn"
              onClick={handleBackToList}
              aria-label="Quay lại danh sách trò chuyện"
              title="Quay lại danh sách"
            >
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            </button>
            {isGroupMode && activeGroup ? (
              <>
                <div className="friendInfo" onClick={() => setIsGroupInfoOpen(true)}>
                  {activeGroup.avatar ? (
                    <img src={activeGroup.avatar} alt={activeGroup.name} className="avaFriend" />
                  ) : (
                    <div className="groupHeaderAvatarFallback">
                      <i className="fa-solid fa-users" />
                    </div>
                  )}
                  <div className="friendDetails">
                    <p className="nameFriend">{activeGroup.name}</p>
                    {groupTypingNames.length > 0 ? (
                      <p className="typingStatus">
                        {groupTypingNames.slice(0, 2).join(', ')} đang nhập...
                      </p>
                    ) : (
                      <p className="onlineStatus neutral">
                        {(activeGroup.participants || []).length} thành viên
                      </p>
                    )}
                  </div>
                </div>
                <div className="actions">
                  <i
                    className={`fa-solid fa-magnifying-glass ${isChatSearchOpen ? 'activeAction' : ''}`}
                    onClick={() => setIsChatSearchOpen((prev) => !prev)}
                    title="Tìm kiếm tin nhắn trong nhóm"
                  ></i>
                  <i
                    className="fa-regular fa-folder-open"
                    onClick={() => setIsSharedDrawerOpen(true)}
                    title="Kho ảnh, tệp & liên kết"
                  ></i>
                  <i
                    className="fa-solid fa-circle-info"
                    onClick={() => setIsGroupInfoOpen(true)}
                    title="Thông tin & Thành viên nhóm"
                  ></i>
                </div>
              </>
            ) : (
              userChoosen && (
                <>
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
                        <p className="onlineStatus offline">Không hoạt động</p>
                      )}
                    </div>
                  </div>
                  <div className="actions">
                    <i
                      className={`fa-solid fa-magnifying-glass ${isChatSearchOpen ? 'activeAction' : ''}`}
                      onClick={() => setIsChatSearchOpen((prev) => !prev)}
                      title="Tìm kiếm tin nhắn"
                    ></i>
                    <i
                      className="fa-regular fa-folder-open"
                      onClick={() => setIsSharedDrawerOpen(true)}
                      title="Kho ảnh, tệp & liên kết"
                    ></i>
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
                </>
              )
            )}
          </div>

          {isChatSearchOpen && activeTargetId && (
            <ChatSearchBar
              key={`${isGroupMode ? 'g' : 'd'}-${activeTargetId}`}
              mode={isGroupMode ? 'group' : 'direct'}
              targetId={activeTargetId}
              onJumpToMessage={handleJumpToMessage}
              onClose={() => setIsChatSearchOpen(false)}
            />
          )}

          <PinnedMessagesBanner
            pinnedMessages={pinnedMessages}
            onJumpToMessage={handleJumpToMessage}
            onUnpin={handleUnpinById}
          />

          {!isGroupMode && callStatusMessage && !callAccepted && !isCalling && (
            <div className="callBanner statusNotice">
              <p>
                <i className="fa-solid fa-circle-info"></i> {callStatusMessage}
              </p>
            </div>
          )}

          <div className="chatMessgae" ref={chatContainerRef} onScroll={handleChatScroll}>
            {activeIsLoadingOlder && (
              <p className="chatHistoryState">Đang tải tin nhắn cũ hơn...</p>
            )}
            {!activeIsLoadingOlder && !activeHasMore && activeMessages.length > 0 && (
              <p className="chatHistoryState">Bạn đã xem đến đầu cuộc trò chuyện.</p>
            )}
            {!activeIsLoadingOlder && activeMessages.length === 0 && (
              <div className="chatEmptyState">
                <i className="fa-regular fa-paper-plane" aria-hidden="true" />
                <p>
                  {isGroupMode
                    ? `Bắt đầu cuộc trò chuyện trong nhóm ${activeGroup?.name || ''}`
                    : `Hãy gửi lời chào đầu tiên tới ${userChoosen?.fullname || 'người bạn này'}`}
                </p>
              </div>
            )}
            {activeMessages.map((message) => {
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
                !isGroupMode && isMine && Boolean(message._id && message._id === lastMyMessageId);
              const groupSender = isGroupMode
                ? message.senderInfo || groupParticipantMap.get(message.user1)
                : null;
              const senderAvatar = isGroupMode
                ? groupSender?.avatar || images.avaFriend
                : userChoosen?.avatar || images.avaFriend;

              const bubbleNode = (
                <MessageBubble
                  message={message}
                  isMine={isMine}
                  nowMs={nowMs}
                  isPinned={Boolean(message._id && pinnedIdSet.has(message._id))}
                  currentUserId={currentUser?._id}
                  partnerFullname={
                    isGroupMode ? groupSender?.fullname || 'Thành viên' : userChoosen?.fullname
                  }
                  senderLabel={isGroupMode && !isMine ? groupSender?.fullname : undefined}
                  openReactMsgId={openReactMsgId}
                  onSetOpenReactMsgId={setOpenReactMsgId}
                  onReact={isGroupMode ? handleReactGroupMessage : handleReactMessage}
                  onReply={(msg) => {
                    cancelEditingMessage();
                    setReplyingToMessage(msg);
                    chatInputRef.current?.focus();
                  }}
                  onStartEdit={(msg) => {
                    startEditingMessage(msg);
                    chatInputRef.current?.focus();
                  }}
                  onTogglePin={handleTogglePinMessage}
                  onUnsend={isGroupMode ? handleUnsendGroupMessage : handleUnsendMessage}
                  onOpenImageLightbox={setLightboxImageUrl}
                />
              );

              return isMine ? (
                <div
                  className={`meSendColumn ${
                    message._id && highlightedMsgId === message._id ? 'msgJumpHighlight' : ''
                  }`}
                  key={message._id}
                  data-message-id={message._id}
                >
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
                <div
                  className={`friendSend ${
                    message._id && highlightedMsgId === message._id ? 'msgJumpHighlight' : ''
                  }`}
                  key={message._id}
                  data-message-id={message._id}
                >
                  <img src={senderAvatar} alt="avaFriend" className="avaMess" />
                  {bubbleNode}
                </div>
              );
            })}

            {!isGroupMode && isFriendTyping && userChoosen && (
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
            partnerFullname={
              isGroupMode ? activeGroup?.name || 'Nhóm' : userChoosen?.fullname || 'Đối phương'
            }
            inputText={inputText}
            uploadError={uploadError}
            pendingFiles={pendingFiles}
            isUploadingFiles={isUploadingFiles}
            replyingToMessage={replyingToMessage}
            editingMessage={editingMessage}
            linkPreview={chatLinkPreview}
            isRecordingVoice={isRecordingVoice}
            recordingSeconds={recordingSeconds}
            chatInputRef={chatInputRef}
            fileInputRef={fileInputRef}
            onInputChange={handleInputTextChange}
            onSendMessage={async () => {
              await handleSendMessage(chatLinkPreview);
              resetChatLinkPreview();
            }}
            onFileSelect={handleFileSelect}
            onRemovePendingFile={handleRemovePendingFile}
            onCancelReply={() => setReplyingToMessage(null)}
            onCancelEdit={cancelEditingMessage}
            onSubmitEdit={submitEditedMessage}
            onDismissLinkPreview={dismissChatLinkPreview}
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

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        users={allUsers}
        onClose={() => setIsCreateGroupOpen(false)}
        onCreate={handleCreateGroup}
      />

      {isSharedDrawerOpen && activeTargetId && (
        <SharedMediaDrawer
          mode={isGroupMode ? 'group' : 'direct'}
          targetId={activeTargetId}
          title={isGroupMode ? activeGroup?.name || 'Nhóm' : userChoosen?.fullname || 'Hội thoại'}
          onClose={() => setIsSharedDrawerOpen(false)}
          onOpenImageLightbox={(url) => setLightboxImageUrl(url)}
        />
      )}

      <GroupInfoModal
        key={activeGroup?._id || 'no-group'}
        isOpen={isGroupInfoOpen}
        group={activeGroup}
        currentUserId={currentUser?._id}
        allUsers={allUsers}
        onClose={() => setIsGroupInfoOpen(false)}
        onRename={handleRenameGroup}
        onAddMembers={handleAddGroupMembers}
        onRemoveOrLeave={handleRemoveOrLeaveGroup}
      />
    </div>
  );
};

export default Message;
