import React from 'react';
import images from '../../assets/images';
import type { MentionUserItem } from './useMentionAutocomplete';
import './MentionAutocomplete.scss';

export type { MentionUserItem };

interface MentionSuggestionsPopoverProps {
  isOpen: boolean;
  query: string;
  suggestions: MentionUserItem[];
  isLoading: boolean;
  highlightedIndex: number;
  onHoverIndex: (index: number) => void;
  onSelect: (user: MentionUserItem) => void;
  placement?: 'bottom' | 'top';
}

export const MentionSuggestionsPopover: React.FC<MentionSuggestionsPopoverProps> = ({
  isOpen,
  query,
  suggestions,
  isLoading,
  highlightedIndex,
  onHoverIndex,
  onSelect,
  placement = 'bottom',
}) => {
  if (!isOpen) return null;

  return (
    <div
      className={`mentionSuggestionsPopover placement-${placement}`}
      role="listbox"
      aria-label="Gợi ý người dùng nhắc đến"
    >
      <div className="mentionPopoverHeader">
        <span>
          <i className="fa-solid fa-at" aria-hidden="true" />
          {query ? `Tìm "@${query}"` : 'Gợi ý nhắc đến'}
        </span>
        <span className="mentionHintKeys">↑↓ • Enter</span>
      </div>

      {isLoading && suggestions.length === 0 ? (
        <div className="mentionEmptyState">
          <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
          <span>Đang tìm người dùng...</span>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="mentionEmptyState">
          <i className="fa-regular fa-user" aria-hidden="true" />
          <span>Không tìm thấy tài khoản phù hợp</span>
        </div>
      ) : (
        <div className="mentionList">
          {suggestions.map((item, idx) => (
            <button
              key={item._id}
              type="button"
              role="option"
              aria-selected={idx === highlightedIndex}
              className={`mentionItem ${idx === highlightedIndex ? 'isHighlighted' : ''}`}
              onMouseEnter={() => onHoverIndex(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
            >
              <img
                src={item.avatar || images.avatar}
                alt={item.fullname}
                className="mentionAvatar"
              />
              <div className="mentionMeta">
                <span className="mentionFullname">{item.fullname}</span>
                <span className="mentionUsername">@{item.username}</span>
              </div>
              {item.isFollowing && <span className="mentionFollowingTag">Đang theo dõi</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
