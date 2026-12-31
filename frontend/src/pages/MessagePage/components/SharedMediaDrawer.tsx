import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../../api/axios';
import { toast } from '../../../stores/toastStore';
import { decodeDisplayFilename, formatFileSize, handleDownloadAttachment } from './messageHelpers';

type SharedTab = 'media' | 'files' | 'links';

interface SharedMediaItem {
  id: string;
  messageId: string;
  url: string;
  type?: 'image' | 'video' | 'file' | 'audio';
  name?: string;
  size?: number;
  host?: string;
  snippet?: string;
  sentAt?: string;
}

interface SharedMediaDrawerProps {
  mode: 'direct' | 'group';
  targetId: string;
  title: string;
  onClose: () => void;
  onOpenImageLightbox: (url: string) => void;
}

const SharedMediaDrawer: React.FC<SharedMediaDrawerProps> = ({
  mode,
  targetId,
  title,
  onClose,
  onOpenImageLightbox,
}) => {
  const [activeTab, setActiveTab] = useState<SharedTab>('media');
  const [feedState, setFeedState] = useState<{
    key: string;
    items: SharedMediaItem[];
    hasMore: boolean;
    nextCursor: string | null;
  }>({
    key: '',
    items: [],
    hasMore: false,
    nextCursor: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);

  const requestKey = `${mode}:${targetId}:${activeTab}`;
  const loading = feedState.key !== requestKey;
  const items = loading ? [] : feedState.items;
  const hasMore = loading ? false : feedState.hasMore;
  const nextCursor = loading ? null : feedState.nextCursor;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const url =
      mode === 'group'
        ? `/api/conversations/${encodeURIComponent(targetId)}/shared-media`
        : '/api/messages/shared-media';
    const params =
      mode === 'group'
        ? { tab: activeTab, limit: 30 }
        : { friendId: targetId, tab: activeTab, limit: 30 };

    void api
      .get(url, { params })
      .then((res) => {
        if (cancelled) return;
        setFeedState({
          key: requestKey,
          items: Array.isArray(res.data?.data) ? res.data.data : [],
          hasMore: Boolean(res.data?.pagination?.hasMore),
          nextCursor: res.data?.pagination?.nextCursor || null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('Không thể tải kho lưu trữ cuộc trò chuyện.');
          setFeedState({ key: requestKey, items: [], hasMore: false, nextCursor: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, mode, targetId, activeTab]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const url =
        mode === 'group'
          ? `/api/conversations/${encodeURIComponent(targetId)}/shared-media`
          : '/api/messages/shared-media';
      const params =
        mode === 'group'
          ? { tab: activeTab, limit: 30, before: nextCursor }
          : { friendId: targetId, tab: activeTab, limit: 30, before: nextCursor };
      const res = await api.get(url, { params });
      const more: SharedMediaItem[] = Array.isArray(res.data?.data) ? res.data.data : [];
      setFeedState((prev) => ({
        key: requestKey,
        items: [...prev.items, ...more],
        hasMore: Boolean(res.data?.pagination?.hasMore),
        nextCursor: res.data?.pagination?.nextCursor || null,
      }));
    } catch {
      toast.error('Không thể tải thêm mục cũ hơn.');
    } finally {
      setLoadingMore(false);
    }
  };

  const drawer = (
    <div className="sharedDrawerOverlay" onClick={onClose}>
      <aside className="sharedDrawerPanel" onClick={(e) => e.stopPropagation()}>
        <div className="sharedDrawerHeader">
          <div className="sharedDrawerTitle">
            <h4>Kho lưu trữ</h4>
            <span>{title}</span>
          </div>
          <button
            type="button"
            className="sharedDrawerClose"
            onClick={onClose}
            aria-label="Đóng kho lưu trữ"
          >
            ×
          </button>
        </div>

        <div className="sharedDrawerTabs">
          <button
            type="button"
            className={activeTab === 'media' ? 'active' : ''}
            onClick={() => setActiveTab('media')}
          >
            <i className="fa-regular fa-images" aria-hidden="true" />
            <span>Ảnh/Video</span>
          </button>
          <button
            type="button"
            className={activeTab === 'files' ? 'active' : ''}
            onClick={() => setActiveTab('files')}
          >
            <i className="fa-regular fa-file-lines" aria-hidden="true" />
            <span>Tệp</span>
          </button>
          <button
            type="button"
            className={activeTab === 'links' ? 'active' : ''}
            onClick={() => setActiveTab('links')}
          >
            <i className="fa-solid fa-link" aria-hidden="true" />
            <span>Liên kết</span>
          </button>
        </div>

        <div className="sharedDrawerBody">
          {loading ? (
            <p className="sharedDrawerEmpty">Đang tải kho lưu trữ...</p>
          ) : items.length === 0 ? (
            <div className="sharedDrawerEmpty">
              <i className="fa-regular fa-folder-open" aria-hidden="true" />
              <p>
                {activeTab === 'media'
                  ? 'Chưa có ảnh hoặc video nào được chia sẻ.'
                  : activeTab === 'files'
                    ? 'Chưa có tệp tài liệu hoặc tin thoại nào.'
                    : 'Chưa có liên kết nào được chia sẻ.'}
              </p>
            </div>
          ) : activeTab === 'media' ? (
            <div className="sharedMediaGrid">
              {items.map((item) =>
                item.type === 'video' ? (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sharedMediaTile videoTile"
                    title="Mở video"
                  >
                    <video src={item.url} muted preload="metadata" />
                    <span className="sharedVideoPlay">
                      <i className="fa-solid fa-play" />
                    </span>
                  </a>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    className="sharedMediaTile"
                    onClick={() => onOpenImageLightbox(item.url)}
                    title="Xem ảnh"
                  >
                    <img src={item.url} alt={item.name || 'Ảnh'} loading="lazy" />
                  </button>
                )
              )}
            </div>
          ) : activeTab === 'files' ? (
            <div className="sharedFilesList">
              {items.map((item) => {
                const label =
                  item.type === 'audio'
                    ? item.name || 'Tin nhắn thoại'
                    : decodeDisplayFilename(item.name);
                return (
                  <div className="sharedFileRow" key={item.id}>
                    <div className="sharedFileIcon">
                      <i
                        className={`fa-solid ${
                          item.type === 'audio' ? 'fa-microphone-lines' : 'fa-file-lines'
                        }`}
                      />
                    </div>
                    <div className="sharedFileMeta">
                      <strong title={label}>{label}</strong>
                      <span>
                        {item.size
                          ? formatFileSize(item.size)
                          : item.type === 'audio'
                            ? 'Âm thanh'
                            : 'Tệp'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sharedFileDownload"
                      aria-label={`Tải ${label}`}
                      onClick={() => void handleDownloadAttachment(item.url, label)}
                    >
                      <i className="fa-solid fa-download" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="sharedLinksList">
              {items.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sharedLinkRow"
                >
                  <div className="sharedLinkIcon">
                    <i className="fa-solid fa-arrow-up-right-from-square" />
                  </div>
                  <div className="sharedLinkMeta">
                    <strong>{item.host || item.url}</strong>
                    <span className="sharedLinkUrl">{item.url}</span>
                    {item.snippet && <small>{item.snippet}</small>}
                  </div>
                </a>
              ))}
            </div>
          )}

          {hasMore && !loading && (
            <button
              type="button"
              className="sharedLoadMoreBtn"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
            >
              {loadingMore ? 'Đang tải...' : 'Tải thêm'}
            </button>
          )}
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawer, document.body) : drawer;
};

export default SharedMediaDrawer;
