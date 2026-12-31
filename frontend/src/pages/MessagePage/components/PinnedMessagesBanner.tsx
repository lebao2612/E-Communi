import React, { useState } from 'react';
import { Message as MessageItem } from '../../../types/message';
import { summarizeMessageText } from './messageHelpers';

interface PinnedMessagesBannerProps {
  pinnedMessages: MessageItem[];
  onJumpToMessage: (messageId: string) => void;
  onUnpin: (messageId: string) => Promise<void>;
}

const PinnedMessagesBanner: React.FC<PinnedMessagesBannerProps> = ({
  pinnedMessages,
  onJumpToMessage,
  onUnpin,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!pinnedMessages.length) return null;

  const topMessage = pinnedMessages[0];

  return (
    <div className="pinnedMessagesBanner">
      <div className="pinnedTopRow">
        <button
          type="button"
          className="pinnedTopSummary"
          onClick={() => {
            if (topMessage._id) onJumpToMessage(topMessage._id);
          }}
          title="Bấm để nhảy tới tin nhắn đã ghim"
        >
          <span className="pinnedIconWrap">
            <i className="fa-solid fa-thumbtack" aria-hidden="true" />
          </span>
          <div className="pinnedTextBlock">
            <span className="pinnedLabel">
              Tin nhắn đã ghim
              {pinnedMessages.length > 1 ? ` (${pinnedMessages.length})` : ''}
            </span>
            <span className="pinnedSnippet">
              {topMessage.senderInfo?.fullname ? `${topMessage.senderInfo.fullname}: ` : ''}
              {summarizeMessageText(topMessage)}
            </span>
          </div>
        </button>

        <div className="pinnedTopActions">
          {pinnedMessages.length > 1 && (
            <button
              type="button"
              className="pinnedToggleBtn"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label="Mở danh sách tin nhắn đã ghim"
            >
              <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
            </button>
          )}
          {topMessage._id && pinnedMessages.length === 1 && (
            <button
              type="button"
              className="pinnedUnpinBtn"
              title="Bỏ ghim tin nhắn"
              aria-label="Bỏ ghim tin nhắn"
              onClick={() => {
                if (topMessage._id) void onUnpin(topMessage._id);
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {expanded && pinnedMessages.length > 1 && (
        <div className="pinnedExpandedList">
          {pinnedMessages.map((msg) => (
            <div className="pinnedExpandedRow" key={msg._id}>
              <button
                type="button"
                className="pinnedExpandedJump"
                onClick={() => {
                  if (msg._id) onJumpToMessage(msg._id);
                  setExpanded(false);
                }}
              >
                <strong>{msg.senderInfo?.fullname || 'Tin nhắn'}</strong>
                <span>{summarizeMessageText(msg)}</span>
              </button>
              <button
                type="button"
                className="pinnedUnpinBtn"
                title="Bỏ ghim"
                aria-label="Bỏ ghim"
                onClick={() => {
                  if (msg._id) void onUnpin(msg._id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PinnedMessagesBanner;
