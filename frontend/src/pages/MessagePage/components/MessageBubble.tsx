import React from 'react';
import { Message as MessageItem, ReplyPreviewMessage } from '../../../types/message';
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
  currentUserId?: string;
  partnerFullname?: string;
  senderLabel?: string;
  openReactMsgId: string | null;
  onSetOpenReactMsgId: (id: string | null) => void;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onReply: (message: MessageItem) => void;
  onUnsend: (messageId: string) => Promise<void>;
  onOpenImageLightbox: (url: string) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMine,
  currentUserId,
  partnerFullname,
  senderLabel,
  openReactMsgId,
  onSetOpenReactMsgId,
  onReact,
  onReply,
  onUnsend,
  onOpenImageLightbox,
}) => {
  const attachments = message.attachments || [];
  const reactions = message.reactions || [];
  const replyObj =
    message.replyTo && typeof message.replyTo === 'object'
      ? (message.replyTo as ReplyPreviewMessage)
      : null;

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
