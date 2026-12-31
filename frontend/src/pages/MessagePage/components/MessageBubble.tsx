import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Message as MessageItem, ReplyPreviewMessage } from '../../../types/message';
import LinkPreviewCard from '../../../components/LinkPreview/LinkPreviewCard';
import {
  decodeDisplayFilename,
  formatFileSize,
  handleDownloadAttachment,
  QUICK_REACTIONS,
  summarizeMessageText,
} from './messageHelpers';

interface MessageBubbleProps {
  message: MessageItem;
  isMine: boolean;
  nowMs: number;
  isPinned?: boolean;
  currentUserId?: string;
  partnerFullname?: string;
  senderLabel?: string;
  openReactMsgId: string | null;
  onSetOpenReactMsgId: (id: string | null) => void;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onReply: (message: MessageItem) => void;
  onStartEdit?: (message: MessageItem) => void;
  onTogglePin?: (message: MessageItem) => Promise<void>;
  onUnsend: (messageId: string) => Promise<void>;
  onOpenImageLightbox: (url: string) => void;
}

const EDIT_WINDOW_MS = 15 * 60 * 1000;

const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMine,
  nowMs,
  isPinned = false,
  currentUserId,
  partnerFullname,
  senderLabel,
  openReactMsgId,
  onSetOpenReactMsgId,
  onReact,
  onReply,
  onStartEdit,
  onTogglePin,
  onUnsend,
  onOpenImageLightbox,
}) => {
  const navigate = useNavigate();
  const attachments = message.attachments || [];
  const reactions = message.reactions || [];
  const replyObj =
    message.replyTo && typeof message.replyTo === 'object'
      ? (message.replyTo as ReplyPreviewMessage)
      : null;
  const storyReply = message.storyReply?.storyId ? message.storyReply : null;
  const isStoryReplyExpired = Boolean(
    storyReply && (!storyReply.expiresAt || new Date(storyReply.expiresAt).getTime() <= nowMs)
  );
  const canEditMessage = Boolean(
    isMine &&
    message._id &&
    !message.isDeleted &&
    message.messageType === 'text' &&
    message.sentAt &&
    nowMs - new Date(message.sentAt).getTime() <= EDIT_WINDOW_MS
  );

  const groupedReactions = reactions.reduce<
    Array<{ emoji: string; count: number; reactedByMe: boolean }>
  >((acc, r) => {
    const found = acc.find((item) => item.emoji === r.emoji);
    const byMe = Boolean(currentUserId && r.userId === currentUserId);
    if (found) {
      found.count += 1;
      if (byMe) found.reactedByMe = true;
    } else {
      acc.push({ emoji: r.emoji, count: 1, reactedByMe: byMe });
    }
    return acc;
  }, []);

  const canInteract = Boolean(
    message._id && !message.isDeleted && message.messageType !== 'system'
  );
  const isReactTrayOpen = Boolean(message._id && openReactMsgId === message._id);

  return (
    <div className={`msgRowGroup ${isMine ? 'isMine' : 'isFriend'}`}>
      {canInteract && (
        <div className={`msgHoverActions ${isReactTrayOpen ? 'forceVisible' : ''}`}>
          <div className="msgReactTriggerWrap">
            <button
              type="button"
              className="msgActionIconBtn"
              title="Thả cảm xúc"
              aria-label="Thả cảm xúc"
              onClick={() => onSetOpenReactMsgId(isReactTrayOpen ? null : message._id || null)}
            >
              <i className="fa-regular fa-face-smile" />
            </button>
            {isReactTrayOpen && (
              <div className={`quickReactTray ${isMine ? 'alignRight' : 'alignLeft'}`}>
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="quickReactEmoji"
                    onClick={() => {
                      if (message._id) void onReact(message._id, emoji);
                      onSetOpenReactMsgId(null);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className="msgActionIconBtn"
            title="Trả lời tin nhắn"
            aria-label="Trả lời tin nhắn"
            onClick={() => {
              onReply(message);
              onSetOpenReactMsgId(null);
            }}
          >
            <i className="fa-solid fa-reply" />
          </button>
          {onTogglePin && (
            <button
              type="button"
              className={`msgActionIconBtn ${isPinned ? 'activePin' : ''}`}
              title={isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
              aria-label={isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
              onClick={() => {
                void onTogglePin(message);
                onSetOpenReactMsgId(null);
              }}
            >
              <i className="fa-solid fa-thumbtack" />
            </button>
          )}
          {canEditMessage && onStartEdit && (
            <button
              type="button"
              className="msgActionIconBtn"
              title="Chỉnh sửa tin nhắn (trong 15 phút)"
              aria-label="Chỉnh sửa tin nhắn"
              onClick={() => {
                onStartEdit(message);
                onSetOpenReactMsgId(null);
              }}
            >
              <i className="fa-solid fa-pen" />
            </button>
          )}
          {isMine && (
            <button
              type="button"
              className="msgActionIconBtn danger"
              title="Thu hồi tin nhắn"
              aria-label="Thu hồi tin nhắn"
              onClick={() => {
                if (message._id) void onUnsend(message._id);
                onSetOpenReactMsgId(null);
              }}
            >
              <i className="fa-solid fa-rotate-left" />
            </button>
          )}
        </div>
      )}

      <div className="msgBubbleStack">
        {senderLabel && !isMine && <span className="groupMsgSenderName">{senderLabel}</span>}
        {message.isDeleted ? (
          <div className={`msgBubble unsentBubble ${isMine ? 'meBubble' : 'youBubble'}`}>
            <span className="unsentText">
              <i className="fa-solid fa-ban" aria-hidden="true" /> Tin nhắn đã được thu hồi
            </span>
          </div>
        ) : (
          <div className={`msgBubble ${isMine ? 'meBubble' : 'youBubble'}`}>
            {storyReply && (
              <div
                className={`msgStoryReplyCard ${isStoryReplyExpired ? 'expired' : 'clickable'}`}
                onClick={() => {
                  if (!isStoryReplyExpired && storyReply.storyId) {
                    navigate(`/?openStory=${encodeURIComponent(storyReply.storyId)}`);
                  }
                }}
                role={!isStoryReplyExpired ? 'button' : undefined}
                tabIndex={!isStoryReplyExpired ? 0 : undefined}
                onKeyDown={(e) => {
                  if (
                    !isStoryReplyExpired &&
                    storyReply.storyId &&
                    (e.key === 'Enter' || e.key === ' ')
                  ) {
                    e.preventDefault();
                    navigate(`/?openStory=${encodeURIComponent(storyReply.storyId)}`);
                  }
                }}
              >
                <div className="storyReplyHeader">
                  <i className="fa-regular fa-circle-play" aria-hidden="true" />
                  <span>{isMine ? 'Bạn đã trả lời tin' : 'Đã trả lời tin của bạn'}</span>
                </div>
                <div className="storyReplyPreviewBody">
                  {!isStoryReplyExpired &&
                  storyReply.mediaType === 'image' &&
                  storyReply.mediaUrl ? (
                    <img
                      src={storyReply.mediaUrl}
                      alt="Tin 24h"
                      className="storyReplyThumb"
                      loading="lazy"
                    />
                  ) : !isStoryReplyExpired && storyReply.mediaType === 'video' ? (
                    <div className="storyReplyThumb videoThumb">
                      <i className="fa-solid fa-play" aria-hidden="true" />
                    </div>
                  ) : (
                    <div
                      className="storyReplyThumb textThumb"
                      style={
                        !isStoryReplyExpired && storyReply.backgroundColor
                          ? { background: storyReply.backgroundColor }
                          : undefined
                      }
                    >
                      <i
                        className={`fa-solid ${isStoryReplyExpired ? 'fa-clock' : 'fa-quote-left'}`}
                        aria-hidden="true"
                      />
                    </div>
                  )}
                  <div className="storyReplyMeta">
                    {isStoryReplyExpired ? (
                      <span className="storyReplyExpiredBadge">Tin đã hết hạn</span>
                    ) : (
                      <span className="storyReplySnippet">
                        {storyReply.caption ||
                          (storyReply.mediaType === 'video' ? 'Tin video 24h' : 'Tin hình ảnh 24h')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
            {replyObj && (
              <div className="msgReplyQuote">
                <span className="replyQuoteAuthor">
                  {replyObj.user1 === currentUserId ? 'Bạn' : partnerFullname || 'Đối phương'}
                </span>
                <span className="replyQuoteText">{summarizeMessageText(replyObj)}</span>
              </div>
            )}
            {attachments.length > 0 && (
              <div className="msgAttachments">
                {attachments.map((att, idx) =>
                  att.type === 'image' ? (
                    <img
                      key={`${att.url}-${idx}`}
                      src={att.url}
                      alt={att.name || 'Ảnh đính kèm'}
                      className="msgImageAttachment"
                      onClick={() => onOpenImageLightbox(att.url)}
                    />
                  ) : att.type === 'video' ? (
                    <video
                      key={`${att.url}-${idx}`}
                      src={att.url}
                      controls
                      playsInline
                      preload="metadata"
                      className="msgVideoAttachment"
                    />
                  ) : att.type === 'audio' ? (
                    <div key={`${att.url}-${idx}`} className="msgAudioAttachmentWrap">
                      <i className="fa-solid fa-microphone-lines audioIcon" aria-hidden="true" />
                      <audio
                        src={att.url}
                        controls
                        preload="metadata"
                        className="msgAudioAttachment"
                      />
                    </div>
                  ) : (
                    <div key={`${att.url}-${idx}`} className="msgFileAttachment">
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="fileOpenLink"
                        title="Mở xem tệp"
                      >
                        <i className="fa-solid fa-file-lines fileIcon"></i>
                        <div className="fileMeta">
                          <span className="fileName">{decodeDisplayFilename(att.name)}</span>
                          {att.size ? (
                            <span className="fileSize">{formatFileSize(att.size)}</span>
                          ) : null}
                        </div>
                      </a>
                      <button
                        type="button"
                        className="fileDownloadBtn"
                        title="Tải tệp về máy"
                        aria-label={`Tải xuống ${decodeDisplayFilename(att.name)}`}
                        onClick={() =>
                          void handleDownloadAttachment(att.url, decodeDisplayFilename(att.name))
                        }
                      >
                        <i className="fa-solid fa-download downloadIcon"></i>
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
            {message.content && <span className="msgText">{message.content}</span>}
            {message.linkPreview?.url && <LinkPreviewCard preview={message.linkPreview} compact />}
            {(message.editedAt || isPinned) && (
              <div className="msgInlineMetaFlags">
                {isPinned && (
                  <span className="msgPinBadge" title="Tin nhắn đã được ghim">
                    <i className="fa-solid fa-thumbtack" aria-hidden="true" /> Đã ghim
                  </span>
                )}
                {message.editedAt && <span className="msgEditedBadge">Đã chỉnh sửa</span>}
              </div>
            )}
          </div>
        )}

        {groupedReactions.length > 0 && !message.isDeleted && (
          <div className={`msgReactionsBar ${isMine ? 'alignRight' : 'alignLeft'}`}>
            {groupedReactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                className={`msgReactionChip ${r.reactedByMe ? 'mine' : ''}`}
                onClick={() => message._id && void onReact(message._id, r.emoji)}
                title="Bấm để thả hoặc gỡ cảm xúc"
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

export default MessageBubble;
