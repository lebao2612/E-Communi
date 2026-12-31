import React, { useEffect, useState } from 'react';
import api from '../../../api/axios';
import useDebounce from '../../../hooks/useDebounce';
import { Message as MessageItem } from '../../../types/message';
import { highlightSearchText } from '../../../utils/highlightSearchText';
import { summarizeMessageText } from './messageHelpers';

interface ChatSearchBarProps {
  mode: 'direct' | 'group';
  targetId: string;
  onJumpToMessage: (messageId: string) => void;
  onClose: () => void;
}

const ChatSearchBar: React.FC<ChatSearchBarProps> = ({
  mode,
  targetId,
  onJumpToMessage,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<{ key: string; items: MessageItem[] }>({
    key: '',
    items: [],
  });
  const debounced = useDebounce(query, 280);
  const trimmed = debounced.trim();
  const requestKey = trimmed ? `${mode}:${targetId}:${trimmed}` : '';
  const loading = Boolean(requestKey && searchState.key !== requestKey);
  const results = requestKey && searchState.key === requestKey ? searchState.items : [];

  useEffect(() => {
    if (!requestKey) return;

    let cancelled = false;
    const url =
      mode === 'group'
        ? `/api/conversations/${encodeURIComponent(targetId)}/messages/search`
        : '/api/messages/search';
    const params =
      mode === 'group' ? { q: trimmed, limit: 30 } : { friendId: targetId, q: trimmed, limit: 30 };

    void api
      .get(url, { params })
      .then((res) => {
        if (!cancelled) {
          setSearchState({
            key: requestKey,
            items: Array.isArray(res.data?.data) ? res.data.data : [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSearchState({ key: requestKey, items: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, trimmed, mode, targetId]);

  const formatTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  };

  return (
    <div className="chatSearchBarPanel">
      <div className="chatSearchInputRow">
        <i className="fa-solid fa-magnifying-glass searchIcon" aria-hidden="true" />
        <input
          type="text"
          className="chatSearchInput"
          placeholder="Tìm kiếm tin nhắn trong cuộc trò chuyện..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
          autoFocus
        />
        {query && (
          <button
            type="button"
            className="chatSearchClearBtn"
            onClick={() => setQuery('')}
            aria-label="Xóa từ khóa"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        )}
        <button
          type="button"
          className="chatSearchCloseBtn"
          onClick={onClose}
          aria-label="Đóng tìm kiếm"
        >
          Đóng
        </button>
      </div>

      {trimmed && (
        <div className="chatSearchResultsList">
          {loading ? (
            <p className="chatSearchState">Đang tìm kiếm...</p>
          ) : results.length === 0 ? (
            <p className="chatSearchState">Không tìm thấy tin nhắn nào khớp "{trimmed}"</p>
          ) : (
            <>
              <div className="chatSearchCount">Tìm thấy {results.length} kết quả</div>
              {results.map((msg) => (
                <button
                  key={msg._id}
                  type="button"
                  className="chatSearchResultRow"
                  onClick={() => {
                    if (msg._id) onJumpToMessage(msg._id);
                  }}
                >
                  <div className="resultHeader">
                    <strong>{msg.senderInfo?.fullname || 'Tin nhắn'}</strong>
                    <span>{formatTime(msg.sentAt)}</span>
                  </div>
                  <p className="resultSnippet">
                    {highlightSearchText(summarizeMessageText(msg), trimmed)}
                  </p>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default ChatSearchBar;
