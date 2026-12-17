import { useEffect, useRef, useState } from 'react';
import images from '../../assets/images';
import './message.scss'
import { useMessageLogic } from '../../scripts/message'
import { useWebRTC } from '../../hooks/useWebRTC';
import IncomingCallModal from '../../components/IncomingCallModal/IncomingCallModal';
import EmojiPickerButton, { insertEmojiAtCursor } from '../../components/EmojiPicker/EmojiPickerButton';
import { usePresenceStore } from '../../stores/presenceStore';
import { Message as MessageItem } from '../../types/message';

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

const safePlay = (element: HTMLMediaElement | null) => {
    if (!element) return;

    const playPromise = element.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
            // Ignore autoplay rejections; user interaction will start playback later.
        });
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
    } = useMessageLogic();

    const chatInputRef = useRef<HTMLInputElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

    const {
        localStream,
        remoteStream,
        receivingCall,
        isCalling,
        callerEnv,
        callAccepted,
        activeCallType,
        callStatusMessage,
        isMuted,
        isCameraOff,
        isScreenSharing,
        isPartnerScreenSharing,
        callUser,
        answerCall,
        rejectCall,
        leaveCall,
        toggleAudio,
        toggleVideo,
        toggleScreenShare,
    } = useWebRTC();

    const onlineUserIds = usePresenceStore((state) => state.onlineUserIds);

    const localMediaRef = useRef<HTMLVideoElement | null>(null);
    const remoteMediaRef = useRef<HTMLVideoElement | null>(null);
    const localAudioRef = useRef<HTMLAudioElement | null>(null);
    const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        if (localMediaRef.current) {
            localMediaRef.current.srcObject = localStream;
            safePlay(localMediaRef.current);
        }
        if (localAudioRef.current) {
            localAudioRef.current.srcObject = localStream;
            safePlay(localAudioRef.current);
        }
    }, [localStream]);

    useEffect(() => {
        if (remoteMediaRef.current) {
            remoteMediaRef.current.srcObject = remoteStream;
            safePlay(remoteMediaRef.current);
        }
        if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            safePlay(remoteAudioRef.current);
        }
    }, [remoteStream]);

    const isVideoCall = Boolean(
        activeCallType === 'video' ||
        callerEnv?.type === 'video' ||
        (localStream && localStream.getVideoTracks().length > 0) ||
        (remoteStream && remoteStream.getVideoTracks().length > 0)
    );

    const renderMessageContent = (message: MessageItem, isMine: boolean) => {
        const attachments = message.attachments || [];
        return (
            <div className={`msgBubble ${isMine ? 'meBubble' : 'youBubble'}`}>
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
        );
    };

    return (
        <div className='messagePage'>
            <IncomingCallModal
                isVisible={Boolean(receivingCall && callerEnv && !callAccepted)}
                callerEnv={callerEnv}
                onAccept={answerCall}
                onReject={rejectCall}
            />

            <div className='messageList'>
                <div className='messageHeader'>
                    <div className='messageTitle'>
                        <h2 className=''>Messages</h2>
                        <i className="fa-regular fa-pen-to-square"></i>
                    </div>
                    <div className='inputSearch'>
                        <i className="fa-solid fa-magnifying-glass"></i>
                        <input type="text" className='searchMess' placeholder='Search Messages' onChange={handleSearchFriend} value={friendSearch} />
                        <i className="fa-solid fa-sliders"></i>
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

                            <i className="fa-solid fa-camera"></i>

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
                                title='Audio call'
                            ></i>
                            <i
                                className="fa-solid fa-video"
                                onClick={() => userChoosen && callUser(userChoosen, 'video')}
                                title='Video call'
                            ></i>
                            <i className="fa-solid fa-ellipsis-vertical"></i>
                        </div>
                    </div>

                    {callStatusMessage && !callAccepted && !isCalling && (
                        <div className='callBanner statusNotice'>
                            <p>
                                <i className='fa-solid fa-circle-info'></i> {callStatusMessage}
                            </p>
                        </div>
                    )}

                    {isCalling && !callAccepted && (
                        <div className='callBanner calling'>
                            <p>
                                <span className='ringingDot'></span>
                                Đang gọi {activeCallType === 'video' ? 'video' : 'thoại'}... (tự động hủy sau 40s)
                            </p>
                            <button className='callBtn end' onClick={leaveCall}>Hủy cuộc gọi</button>
                        </div>
                    )}

                    {callAccepted && (
                        <div className='callBanner active'>
                            <p>
                                {isScreenSharing
                                    ? '🖥️ Bạn đang chia sẻ màn hình'
                                    : isPartnerScreenSharing
                                        ? '🖥️ Đối phương đang chia sẻ màn hình'
                                        : 'Cuộc gọi đang kết nối'}
                            </p>
                            <div className='callActions'>
                                <button
                                    type='button'
                                    className={`callBtn control ${isMuted ? 'toggledOff' : ''}`}
                                    onClick={toggleAudio}
                                    title={isMuted ? 'Bật micro' : 'Tắt micro'}
                                >
                                    <i className={`fa-solid ${isMuted ? 'fa-microphone-slash' : 'fa-microphone'}`}></i>
                                </button>
                                {isVideoCall && (
                                    <>
                                        <button
                                            type='button'
                                            className={`callBtn control ${isCameraOff ? 'toggledOff' : ''}`}
                                            onClick={toggleVideo}
                                            title={isCameraOff ? 'Bật camera' : 'Tắt camera'}
                                        >
                                            <i className={`fa-solid ${isCameraOff ? 'fa-video-slash' : 'fa-video'}`}></i>
                                        </button>
                                        <button
                                            type='button'
                                            className={`callBtn control ${isScreenSharing ? 'screenActive' : ''}`}
                                            onClick={toggleScreenShare}
                                            title={isScreenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
                                        >
                                            <i className='fa-solid fa-desktop'></i>
                                        </button>
                                    </>
                                )}
                                <button type='button' className='callBtn end' onClick={leaveCall}>
                                    Kết thúc
                                </button>
                            </div>
                        </div>
                    )}

                    {callAccepted && isVideoCall && (
                        <div className={`videoCallPanel ${isPartnerScreenSharing ? 'screenShareMode' : ''}`}>
                            {isPartnerScreenSharing && (
                                <span className='screenShareBadge'>
                                    <i className='fa-solid fa-desktop'></i> Đang chia sẻ màn hình
                                </span>
                            )}
                            <video ref={remoteMediaRef} autoPlay playsInline className='videoRemote' />
                            <video ref={localMediaRef} autoPlay playsInline muted className='videoLocal' />
                        </div>
                    )}

                    <audio ref={localAudioRef} autoPlay muted />
                    <audio ref={remoteAudioRef} autoPlay />

                    <div className='chatMessgae' ref={chatContainerRef} onScroll={handleChatScroll}>
                        {isLoadingOlderMessages && (
                            <p className='chatHistoryState'>Loading older messages...</p>
                        )}
                        {!isLoadingOlderMessages && !hasMoreMessages && messages.length > 0 && (
                            <p className='chatHistoryState'>You reached the beginning of this conversation.</p>
                        )}
                        {messages.map((message) => {
                            if (message.messageType === 'system') {
                                return (
                                    <div className='systemMessage' key={message._id}>
                                        <span>{message.content}</span>
                                    </div>
                                );
                            }

                            const isMine = message.user1 === currentUser?._id;
                            return isMine ? (
                                <div className='meSendWrapper' key={message._id}>
                                    {renderMessageContent(message, true)}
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

                    <div className='inputMessage'>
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