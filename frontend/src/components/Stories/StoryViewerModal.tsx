import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import images from '../../assets/images';
import VerifiedBadge from '../VerifiedBadge/VerifiedBadge';
import { StoryGroup, StoryViewerItem } from '../../types/story';
import { formatTimeAgo } from '../../utils/dateUtils';
import { toast } from '../../stores/toastStore';
import { useMessageStore } from '../../stores/messageStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const STORY_REACTIONS = ['❤️', '🔥', '😂', '😮', '👏', '😍'];
const STORY_DURATION_MS = 5000;

interface StoryViewerModalProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  initialStoryIndex: number;
  currentUserId?: string;
  onClose: () => void;
  onMarkViewed: (storyId: string) => Promise<void>;
  onReact: (storyId: string, emoji: string) => Promise<void>;
  onDelete: (storyId: string) => Promise<void>;
}

const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  groups,
  initialGroupIndex,
  initialStoryIndex,
  currentUserId,
  onClose,
  onMarkViewed,
  onReact,
  onDelete,
}) => {
  const navigate = useNavigate();
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(initialStoryIndex);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerItem[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isReplyFocused, setIsReplyFocused] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressRef = useRef(0);

  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];
  const isOwner = Boolean(currentUserId && currentGroup?.author._id === currentUserId);
  const isEffectivelyPaused = isPaused || showViewers || isReplyFocused || isSendingReply;

  const goNext = useCallback(() => {
    setShowViewers(false);
    progressRef.current = 0;
    setProgress(0);
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIdx + 1 < currentGroup.stories.length) {
      setStoryIdx(storyIdx + 1);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx(groupIdx + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  }, [currentGroup, storyIdx, groupIdx, groups.length, onClose]);

  const goPrev = useCallback(() => {
    setShowViewers(false);
    progressRef.current = 0;
    setProgress(0);
    if (storyIdx > 0) {
      setStoryIdx(storyIdx - 1);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx(groupIdx - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
    }
  }, [storyIdx, groupIdx, groups]);

  useEffect(() => {
    if (!currentStory) {
      onClose();
      return;
    }
    if (!currentStory.viewedByMe) {
      void onMarkViewed(currentStory._id);
    }
  }, [currentStory, onMarkViewed, onClose]);

  // Sync video pause/play with header pause button, viewers drawer, and reply input
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || currentStory?.mediaType !== 'video') return;
    if (isEffectivelyPaused) {
      vid.pause();
    } else {
      void vid.play().catch(() => {});
    }
  }, [currentStory?._id, currentStory?.mediaType, isEffectivelyPaused]);

  // Auto-advance timer for image & text stories (never calls setState inside another updater)
  useEffect(() => {
    if (!currentStory || currentStory.mediaType === 'video' || isEffectivelyPaused) return;
    const stepMs = 50;
    const increment = (stepMs / STORY_DURATION_MS) * 100;
    const timer = setInterval(() => {
      const nextValue = progressRef.current + increment;
      if (nextValue >= 100) {
        clearInterval(timer);
        progressRef.current = 0;
        goNext();
        return;
      }
      progressRef.current = nextValue;
      setProgress(nextValue);
    }, stepMs);
    return () => clearInterval(timer);
  }, [currentStory, isEffectivelyPaused, goNext]);

  // Keyboard shortcuts (ignored while typing a story reply)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, goNext, goPrev]);

  const handleSendStoryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStory || !currentGroup || isOwner || isSendingReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;

    setIsSendingReply(true);
    try {
      const res = await api.post(`/api/stories/${currentStory._id}/reply`, {
        content: trimmed,
      });
      if (res.data?.data) {
        useMessageStore.getState().appendMessage(currentGroup.author._id, res.data.data);
      }
      setReplyText('');
      setIsReplyFocused(false);
      toast.success(`Đã gửi phản hồi tin tới ${currentGroup.author.fullname}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi phản hồi tin lúc này.'));
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleOpenViewers = async () => {
    if (!currentStory || !isOwner) return;
    setShowViewers(true);
    setLoadingViewers(true);
    try {
      const res = await api.get(`/api/stories/${currentStory._id}/viewers`);
      setViewers(res.data?.data?.viewers || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải danh sách người xem.'));
    } finally {
      setLoadingViewers(false);
    }
  };

  const handleDelete = async () => {
    if (!currentStory || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(currentStory._id);
      toast.success('Đã xóa tin!');
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa tin.'));
    } finally {
      setIsDeleting(false);
    }
  };

  if (!currentGroup || !currentStory) return null;

  return (
    <div className="storyViewerOverlay" onClick={onClose}>
      <div className="storyViewerStage" onClick={(e) => e.stopPropagation()}>
        <div className="storyProgressRow">
          {currentGroup.stories.map((s, idx) => (
            <div key={s._id} className="storyProgressTrack">
              <div
                className="storyProgressFill"
                style={{
                  width: idx < storyIdx ? '100%' : idx === storyIdx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        <div className="storyViewerHeader">
          <div
            className="storyViewerAuthor"
            onClick={() => {
              onClose();
              navigate(`/${currentGroup.author.username}`);
            }}
          >
            <img
              src={currentGroup.author.avatar || images.avaFriend}
              alt={currentGroup.author.fullname}
            />
            <div>
              <p className="storyAuthorName">
                {currentGroup.author.fullname}
                <VerifiedBadge verified={currentGroup.author.isVerifiedBadge} size="sm" />
              </p>
              <span className="storyTimeAgo">{formatTimeAgo(currentStory.createdAt)}</span>
            </div>
          </div>

          <div className="storyHeaderControls">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              title={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
              aria-label={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
            >
              <i className={`fa-solid ${isPaused ? 'fa-play' : 'fa-pause'}`} />
            </button>
            {isOwner && (
              <button
                type="button"
                className="danger"
                disabled={isDeleting}
                onClick={() => void handleDelete()}
                title="Xóa tin"
                aria-label="Xóa tin"
              >
                <i className="fa-regular fa-trash-can" />
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Đóng">
              ×
            </button>
          </div>
        </div>

        <div
          className="storyViewerCanvas"
          style={{
            background:
              currentStory.mediaType === 'text' ? currentStory.backgroundColor : '#0f0f0f',
          }}
        >
          <button
            type="button"
            className="storyNavZone prev"
            onClick={goPrev}
            aria-label="Tin trước"
          >
            <i className="fa-solid fa-chevron-left" />
          </button>

          {currentStory.mediaType === 'image' && (
            <img
              src={currentStory.mediaUrl}
              alt={currentStory.caption || 'Story'}
              className="storyViewerMedia"
            />
          )}

          {currentStory.mediaType === 'video' && (
            <video
              ref={videoRef}
              key={currentStory._id}
              src={currentStory.mediaUrl}
              className="storyViewerMedia"
              autoPlay
              playsInline
              controls
              onTimeUpdate={(e) => {
                const vid = e.currentTarget;
                if (vid.duration && Number.isFinite(vid.duration)) {
                  const pct = Math.min(100, (vid.currentTime / vid.duration) * 100);
                  progressRef.current = pct;
                  setProgress(pct);
                }
              }}
              onEnded={goNext}
            />
          )}

          {currentStory.mediaType === 'text' && (
            <p className="storyViewerTextBody">{currentStory.caption}</p>
          )}

          {currentStory.mediaType !== 'text' && currentStory.caption && (
            <div className="storyViewerCaptionBar">{currentStory.caption}</div>
          )}

          <button
            type="button"
            className="storyNavZone next"
            onClick={goNext}
            aria-label="Tin tiếp theo"
          >
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>

        <div className="storyViewerFooter">
          {isOwner ? (
            <button
              type="button"
              className="storyViewersPill"
              onClick={() => void handleOpenViewers()}
            >
              <i className="fa-regular fa-eye" />
              <span>{currentStory.viewersCount} người xem</span>
              {currentStory.reactionsCount > 0 && (
                <span>• {currentStory.reactionsCount} cảm xúc</span>
              )}
            </button>
          ) : (
            <div className="storyViewerInteractStack">
              <form className="storyReplyBar" onSubmit={(e) => void handleSendStoryReply(e)}>
                <input
                  type="text"
                  className="storyReplyInput"
                  placeholder={`Trả lời ${currentGroup.author.fullname}...`}
                  value={replyText}
                  maxLength={1000}
                  onFocus={() => setIsReplyFocused(true)}
                  onBlur={() => setIsReplyFocused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                />
                <button
                  type="submit"
                  className="storyReplySendBtn"
                  disabled={!replyText.trim() || isSendingReply}
                  aria-label="Gửi phản hồi tin"
                  title="Gửi vào tin nhắn"
                >
                  <i className="fa-solid fa-paper-plane" />
                </button>
              </form>
              <div className="storyReactionsBar">
                {STORY_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={`storyReactBtn ${currentStory.myReaction === emoji ? 'active' : ''}`}
                    onClick={() => void onReact(currentStory._id, emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {showViewers && isOwner && (
          <div className="storyViewersDrawer">
            <div className="storyViewersDrawerHeader">
              <h4>Người đã xem ({viewers.length})</h4>
              <button type="button" onClick={() => setShowViewers(false)}>
                ×
              </button>
            </div>
            <div className="storyViewersList">
              {loadingViewers ? (
                <p className="storyViewersEmpty">Đang tải...</p>
              ) : viewers.length === 0 ? (
                <p className="storyViewersEmpty">Chưa có ai xem tin này.</p>
              ) : (
                viewers.map((v) => (
                  <div
                    key={v.user._id}
                    className="storyViewerRow"
                    onClick={() => {
                      onClose();
                      navigate(`/${v.user.username}`);
                    }}
                  >
                    <img src={v.user.avatar || images.avaFriend} alt={v.user.fullname} />
                    <div className="viewerMeta">
                      <strong>{v.user.fullname}</strong>
                      <span>{formatTimeAgo(v.viewedAt)}</span>
                    </div>
                    {v.reaction && <span className="viewerReactionEmoji">{v.reaction}</span>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StoryViewerModal;
