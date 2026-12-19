import { useRef, useState, useMemo } from 'react';
import images from '../../assets/images';
import './message.scss'
import { useMessageLogic } from '../../scripts/message'
import { useWebRTC } from '../../hooks/useWebRTC';
import EmojiPickerButton, { insertEmojiAtCursor } from '../../components/EmojiPicker/EmojiPickerButton';
import { usePresenceStore } from '../../stores/presenceStore';
import { Message as MessageItem, ReplyPreviewMessage } from '../../types/message';

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];

const summarizeMessageText = (msg: ReplyPreviewMessage | MessageItem | null | undefined): string => {
    if (!msg) return '';
    if (msg.isDeleted) return 'Tin nhắn đã được thu hồi';
    if (msg.content && msg.content.trim()) return msg.content.trim();
    const firstAtt = msg.attachments?.[0];
    if (firstAtt?.type === 'image') return '📷 Hình ảnh';
    if (firstAtt?.type === 'video') return '🎬 Video';
    if (firstAtt?.type === 'audio') return '🎙️ Tin nhắn thoại';
    if (firstAtt?.type === 'file') return `📎 ${firstAtt.name || 'Tệp đính kèm'}`;
    return 'Tin nhắn';
};

const formatFileSize = (bytes = 0) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const handleDownloadAttachment = async (url: string, filename = 'attachment') => {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Download failed');
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
        // Fallback: Cloudinary fl_attachment flag to force download
        const downloadUrl = url.includes('/upload/')
            ? url.replace('/upload/', '/upload/fl_attachment/')
            : url;
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    }
};

const Message = () => {
    const {
        currentUser,
        messages,
        inputText,
        setInputText,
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

    const {
        isCalling,
        callAccepted,
        callStatusMessage,
        callUser,
    } = useWebRTC();

    const onlineUserIds = usePresenceStore((state) => state.onlineUserIds);

    // Find the last non-system message sent by the current user to render "Đã gửi" / "Đã xem"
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

    const renderMessageContent = (message: MessageItem, isMine: boolean) => {
        const attachments = message.attachments || [];
        const reactions = message.reactions || [];
        const replyObj =
            message.replyTo && typeof message.replyTo === 'object'
                ? (message.replyTo as ReplyPreviewMessage)
                : null;

        // Group reactions by emoji -> { emoji, count, reactedByMe }
        const groupedReactions = reactions.reduce<Array<{ emoji: string; count: number; reactedByMe: boolean }>>(
            (acc, r) => {
                const found = acc.find((item) => item.emoji === r.emoji);
                const byMe = Boolean(currentUser?._id && r.userId === currentUser._id);
                if (found) {
                    found.count += 1;
                    if (byMe) found.reactedByMe = true;
                } else {
                    acc.push({ emoji: r.emoji, count: 1, reactedByMe: byMe });
                }
                return acc;
            },
            []
        );

        const canInteract = Boolean(message._id && !message.isDeleted && message.messageType !== 'system');
        const isReactTrayOpen = Boolean(message._id && openReactMsgId === message._id);

        return (
            <div className={`msgRowGroup ${isMine ? 'isMine' : 'isFriend'}`}>
                {canInteract && (
                    <div className={`msgHoverActions ${isReactTrayOpen ? 'forceVisible' : ''}`}>
                        <div className='msgReactTriggerWrap'>
                            <button
                                type='button'
                                className='msgActionIconBtn'
                                title='Thả cảm xúc'
                                aria-label='Thả cảm xúc'
                                onClick={() => setOpenReactMsgId(isReactTrayOpen ? null : message._id || null)}
                            >
                                <i className='fa-regular fa-face-smile' />
                            </button>
                            {isReactTrayOpen && (
                                <div className={`quickReactTray ${isMine ? 'alignRight' : 'alignLeft'}`}>
                                    {QUICK_REACTIONS.map((emoji) => (
                                        <button
                                            key={emoji}
                                            type='button'
                                            className='quickReactEmoji'
                                            onClick={() => {
                                                if (message._id) void handleReactMessage(message._id, emoji);
                                                setOpenReactMsgId(null);
                                            }}
                                        >
                                            {emoji}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <button
                            type='button'
                            className='msgActionIconBtn'
                            title='Trả lời tin nhắn'
                            aria-label='Trả lời tin nhắn'
                            onClick={() => {
                                setReplyingToMessage(message);
                                setOpenReactMsgId(null);
                                chatInputRef.current?.focus();
                            }}
                        >
                            <i className='fa-solid fa-reply' />
                        </button>
                        {isMine && (
                            <button
                                type='button'
                                className='msgActionIconBtn danger'
                                title='Thu hồi tin nhắn'
                                aria-label='Thu hồi tin nhắn'
                                onClick={() => {
                                    if (message._id) void handleUnsendMessage(message._id);
                                    setOpenReactMsgId(null);
                                }}
                            >
                                <i className='fa-solid fa-rotate-left' />
                            </button>
                        )}
                    </div>
                )}

                <div className='msgBubbleStack'>
                    {message.isDeleted ? (
                        <div className={`msgBubble unsentBubble ${isMine ? 'meBubble' : 'youBubble'}`}>
                            <span className='unsentText'>
                                <i className='fa-solid fa-ban' aria-hidden='true' /> Tin nhắn đã được thu hồi
                            </span>
                        </div>
                    ) : (
                        <div className={`msgBubble ${isMine ? 'meBubble' : 'youBubble'}`}>
                            {replyObj && (
                                <div className='msgReplyQuote'>
                                    <span className='replyQuoteAuthor'>
                                        {replyObj.user1 === currentUser?._id
                                            ? 'Bạn'
                                            : userChoosen?.fullname || 'Đối phương'}
                                    </span>
                                    <span className='replyQuoteText'>{summarizeMessageText(replyObj)}</span>
                                </div>
                            )}
                            {attachments.length > 0 && (
                                <div className='msgAttachments'>
                                    {attachments.map((att, idx) =>
                                        att.type === 'image' ? (
                                            <img
                                                key={`${att.url}-${idx}`}
                                                src={att.url}
                                                alt={att.name || 'Ảnh đính kèm'}
                                                className='msgImageAttachment'
                                                onClick={() => setLightboxImageUrl(att.url)}
                                            />
                                        ) : att.type === 'video' ? (
                                            <video
                                                key={`${att.url}-${idx}`}
                                                src={att.url}
                                                controls
                                                playsInline
                                                preload='metadata'
                                                className='msgVideoAttachment'
                                            />
                                        ) : att.type === 'audio' ? (
                                            <div key={`${att.url}-${idx}`} className='msgAudioAttachmentWrap'>
                                                <i className='fa-solid fa-microphone-lines audioIcon' aria-hidden='true' />
                                                <audio
                                                    src={att.url}
                                                    controls
                                                    preload='metadata'
                                                    className='msgAudioAttachment'
                                                />
                                            </div>
                                        ) : (
                                            <div key={`${att.url}-${idx}`} className='msgFileAttachment'>
                                                <a
                                                    href={att.url}
                                                    target='_blank'
                                                    rel='noopener noreferrer'
                                                    className='fileOpenLink'
                                                    title='Mở xem tệp'
                                                >
                                                    <i className='fa-solid fa-file-lines fileIcon'></i>
                                                    <div className='fileMeta'>
                                                        <span className='fileName'>{att.name || 'Tệp đính kèm'}</span>
                                                        {att.size ? <span className='fileSize'>{formatFileSize(att.size)}</span> : null}
                                                    </div>
                                                </a>
                                                <button
                                                    type='button'
                                                    className='fileDownloadBtn'
                                                    title='Tải tệp về máy'
                                                    aria-label={`Tải xuống ${att.name || 'tệp đính kèm'}`}
                                                    onClick={() => void handleDownloadAttachment(att.url, att.name || 'attachment')}
                                                >
                                                    <i className='fa-solid fa-download downloadIcon'></i>
                                                </button>
                                            </div>
                                        )
                                    )}
                                </div>
                            )}
                            {message.content && <span className='msgText'>{message.content}</span>}
                        </div>
                    )}

                    {groupedReactions.length > 0 && !message.isDeleted && (
                        <div className={`msgReactionsBar ${isMine ? 'alignRight' : 'alignLeft'}`}>
                            {groupedReactions.map((r) => (
                                <button
                                    key={r.emoji}
                                    type='button'
                                    className={`msgReactionChip ${r.reactedByMe ? 'mine' : ''}`}
                                    onClick={() => message._id && void handleReactMessage(message._id, r.emoji)}
                                    title='Bấm để thả hoặc gỡ cảm xúc'
                                >
                                    <span>{r.emoji}</span>
                                    {r.count > 1 && <small>{r.count}</small>}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className='messagePage'>
            <div className='messageList'>
                <div className='messageHeader'>
                    <div className='messageTitle'>
                        <h2 className=''>Tin nhắn</h2>
                    </div>
                    <div className='inputSearch'>
                        <i className="fa-solid fa-magnifying-glass"></i>
                        <input type="text" className='searchMess' placeholder='Tìm kiếm cuộc trò chuyện...' onChange={handleSearchFriend} value={friendSearch} />
                    </div>
                </div>

                <div className='listFriendMessage'>
                    {filterFriends.map((friend) =>
                        <div
                            className={`friendMessage ${userChoosen?._id === friend._id ? 'choosenFriend' : ''}`}
                            key={friend._id}
                            onClick={() => handleChooseFriend(friend)}>

                            <div className='friendInfo'>
                                <img src={friend.avatar || images.avaFriend} className='friend_ava' alt='FriendAva' />
                                <div className='friendDetails'>
                                    <p className='friendName'>{friend.fullname}</p>
                                    {onlineUserIds.has(friend._id) ? (
                                        <p className='onlineStatus'>Đang hoạt động</p>
                                    ) : <p className='onlineStatus'>Không hoạt động</p>}
                                </div>
                            </div>

                        </div>
                    )}
                </div>
            </div>

            {userChoosen && (
                <div className='messageContent'>

                    <div className='headerMessage'>

                        <div className='friendInfo' onClick={() => handleAvaClick(userChoosen)}>
                            <img src={userChoosen.avatar || images.avaFriend} alt='avaFriend' className='avaFriend' />
                            <div className='friendDetails'>
                                <p className='nameFriend'>{userChoosen.fullname}</p>
                                {isFriendTyping ? (
                                    <p className='typingStatus'>Đang nhập tin nhắn...</p>
                                ) : onlineUserIds.has(userChoosen._id) ? (
                                    <p className='onlineStatus'>Đang hoạt động</p>
                                ) : (
                                    <p className='onlineStatus'>Không hoạt động</p>
                                )}
                            </div>
                        </div>

                        <div className='actions'>
                            <i
                                className="fa-solid fa-phone"
                                onClick={() => userChoosen && callUser(userChoosen, 'audio')}
                                title='Gọi thoại'
                            ></i>
                            <i
                                className="fa-solid fa-video"
                                onClick={() => userChoosen && callUser(userChoosen, 'video')}
                                title='Gọi video'
                            ></i>
                            <i
                                className="fa-solid fa-user"
                                onClick={() => userChoosen && handleAvaClick(userChoosen)}
                                title='Xem trang cá nhân'
                            ></i>
                        </div>
                    </div>

                    {callStatusMessage && !callAccepted && !isCalling && (
                        <div className='callBanner statusNotice'>
                            <p>
                                <i className='fa-solid fa-circle-info'></i> {callStatusMessage}
                            </p>
                        </div>
                    )}

                    <div className='chatMessgae' ref={chatContainerRef} onScroll={handleChatScroll}>
                        {isLoadingOlderMessages && (
                            <p className='chatHistoryState'>Đang tải tin nhắn cũ hơn...</p>
                        )}
                        {!isLoadingOlderMessages && !hasMoreMessages && messages.length > 0 && (
                            <p className='chatHistoryState'>Bạn đã xem đến đầu cuộc trò chuyện.</p>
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
                                    <div className='systemMessage' key={message._id}>
                                        <span>{message.content}</span>
                                        {timeLabel && <small className='systemMessageTime'>{timeLabel}</small>}
                                    </div>
                                );
                            }

                            const isMine = message.user1 === currentUser?._id;
                            const showReadReceipt = isMine && Boolean(message._id && message._id === lastMyMessageId);
                            return isMine ? (
                                <div className='meSendColumn' key={message._id}>
                                    <div className='meSendWrapper'>
                                        {renderMessageContent(message, true)}
                                    </div>
                                    {showReadReceipt && (
                                        <span className={`readReceiptStatus ${message.isRead ? 'isRead' : ''}`}>
                                            <i
                                                className={`fa-solid ${message.isRead ? 'fa-check-double' : 'fa-check'}`}
                                                aria-hidden='true'
                                            />
                                            {message.isRead ? 'Đã xem' : 'Đã gửi'}
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className='friendSend' key={message._id}>
                                    <img src={userChoosen.avatar || images.avaFriend} alt='avaFriend' className='avaMess' />
                                    {renderMessageContent(message, false)}
                                </div>
                            );
                        })}
                        {isFriendTyping && (
                            <div className='friendSend typingIndicatorRow'>
                                <img src={userChoosen.avatar || images.avaFriend} alt='avaFriend' className='avaMess' />
                                <div className='typingBubble' aria-label='Đang nhập tin nhắn'>
                                    <span></span>
                                    <span></span>
                                    <span></span>
                                </div>
                            </div>
                        )}
                        <div ref={chatEndRef} />
                    </div>

                    {uploadError && (
                        <div className='chatUploadError'>
                            <i className='fa-solid fa-circle-exclamation'></i>
                            <span>{uploadError}</span>
                        </div>
                    )}

                    {pendingFiles.length > 0 && (
                        <div className='pendingAttachmentsBar'>
                            {pendingFiles.map((item, idx) => (
                                <div className='pendingItem' key={`${item.file.name}-${idx}`}>
                                    {item.isImage && item.previewUrl ? (
                                        <img src={item.previewUrl} alt={item.file.name} className='pendingThumb' />
                                    ) : item.isVideo && item.previewUrl ? (
                                        <div className='pendingVideoThumbWrapper'>
                                            <video src={item.previewUrl} className='pendingThumb' muted />
                                            <i className='fa-solid fa-play videoPlayBadge'></i>
                                        </div>
                                    ) : (
                                        <div className='pendingFileChip'>
                                            <i className='fa-solid fa-file-lines'></i>
                                            <span className='pendingFileName'>{item.file.name}</span>
                                        </div>
                                    )}
                                    <button
                                        type='button'
                                        className='removePendingBtn'
                                        onClick={() => handleRemovePendingFile(idx)}
                                        aria-label='Xóa tệp'
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {replyingToMessage && (
                        <div className='replyComposerBar'>
                            <div className='replyComposerContent'>
                                <span className='replyComposerTitle'>
                                    <i className='fa-solid fa-reply' aria-hidden='true' /> Đang trả lời{' '}
                                    <strong>
                                        {replyingToMessage.user1 === currentUser?._id
                                            ? 'chính mình'
                                            : userChoosen.fullname}
                                    </strong>
                                </span>
                                <span className='replyComposerSnippet'>{summarizeMessageText(replyingToMessage)}</span>
                            </div>
                            <button
                                type='button'
                                className='replyComposerClose'
                                aria-label='Hủy trả lời'
                                onClick={() => setReplyingToMessage(null)}
                            >
                                ×
                            </button>
                        </div>
                    )}

                    <div className='inputMessage'>
                        {isRecordingVoice ? (
                            <div className='voiceRecordingBar'>
                                <div className='voiceRecordingInfo'>
                                    <span className='voiceRecDot' />
                                    <span className='voiceRecLabel'>
                                        Đang ghi âm thoại •{' '}
                                        {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                                        {String(recordingSeconds % 60).padStart(2, '0')}
                                    </span>
                                </div>
                                <div className='voiceRecordingActions'>
                                    <button
                                        type='button'
                                        className='voiceBtn cancel'
                                        onClick={cancelVoiceRecording}
                                    >
                                        Hủy
                                    </button>
                                    <button
                                        type='button'
                                        className='voiceBtn send'
                                        onClick={() => void sendVoiceRecording()}
                                    >
                                        <i className='fa-solid fa-paper-plane' aria-hidden='true' />
                                        <span>Gửi thoại</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className='attachMessage'>
                                    <EmojiPickerButton
                                        placement='top-left'
                                        ariaLabel='Chèn emoji vào tin nhắn'
                                        onSelect={(emoji) =>
                                            insertEmojiAtCursor(chatInputRef.current, inputText, emoji, handleInputTextChange)
                                        }
                                    />
                                    <button
                                        type='button'
                                        className='attachFileBtn'
                                        onClick={() => fileInputRef.current?.click()}
                                        title='Đính kèm ảnh, video (≤25MB) hoặc tệp tin (≤10MB)'
                                        aria-label='Đính kèm ảnh, video hoặc tệp tin'
                                        disabled={isUploadingFiles}
                                    >
                                        <i className="fa-solid fa-paperclip"></i>
                                    </button>
                                    <button
                                        type='button'
                                        className='attachFileBtn voiceRecordTrigger'
                                        onClick={() => void startVoiceRecording()}
                                        title='Ghi âm tin nhắn thoại'
                                        aria-label='Ghi âm tin nhắn thoại'
                                        disabled={isUploadingFiles}
                                    >
                                        <i className='fa-solid fa-microphone'></i>
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type='file'
                                        multiple
                                        accept='image/*,video/mp4,video/webm,video/quicktime,video/ogg,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip'
                                        style={{ display: 'none' }}
                                        onChange={(e) => {
                                            handleFileSelect(e.target.files);
                                            e.target.value = '';
                                        }}
                                    />
                                </div>
                                <input
                                    ref={chatInputRef}
                                    type='text'
                                    placeholder={isUploadingFiles ? 'Đang tải tệp lên...' : 'Aa'}
                                    className='inputText'
                                    value={inputText}
                                    disabled={isUploadingFiles}
                                    onChange={(e) => handleInputTextChange(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') void handleSendMessage(); }}
                                />
                                <i
                                    className={`fa-solid ${isUploadingFiles ? 'fa-spinner fa-spin' : 'fa-paper-plane'} sendMessage`}
                                    onClick={() => void handleSendMessage()}
                                />
                            </>
                        )}
                    </div>
                </div>
            )}

            {lightboxImageUrl && (
                <div className='chatLightboxOverlay' onClick={() => setLightboxImageUrl(null)}>
                    <button
                        type='button'
                        className='chatLightboxClose'
                        onClick={() => setLightboxImageUrl(null)}
                        aria-label='Đóng ảnh'
                    >
                        ×
                    </button>
                    <img
                        src={lightboxImageUrl}
                        alt='Xem ảnh phóng to'
                        className='chatLightboxImg'
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    )
}

export default Message;