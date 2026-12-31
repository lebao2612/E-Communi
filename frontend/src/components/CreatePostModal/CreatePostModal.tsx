import React, { useState, useRef, useEffect } from 'react';
import api from '../../api/axios';
import { CreatePostModalProps } from './types';
import EmojiPickerButton from '../EmojiPicker/EmojiPickerButton';
import { insertEmojiAtCursor } from '../EmojiPicker/emojiUtils';
import CustomSelect, { CustomSelectOption } from '../CustomSelect/CustomSelect';
import { MentionSuggestionsPopover } from '../MentionAutocomplete/MentionAutocomplete';
import { useMentionAutocomplete } from '../MentionAutocomplete/useMentionAutocomplete';
import LinkPreviewCard from '../LinkPreview/LinkPreviewCard';
import { useLinkPreview } from '../LinkPreview/useLinkPreview';
import PostScheduleBar from './PostScheduleBar';
import PostPollCreator from './PostPollCreator';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';
import './createPostModal.scss';

const toLocalDatetimeInputValue = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']);

const PRIVACY_OPTIONS: CustomSelectOption<'public' | 'followers'>[] = [
  {
    value: 'public',
    label: 'Công khai',
    description: 'Mọi người trên BChat đều thấy',
    icon: 'fa-solid fa-earth-asia',
  },
  {
    value: 'followers',
    label: 'Người theo dõi',
    description: 'Chỉ người theo dõi bạn mới thấy',
    icon: 'fa-solid fa-user-group',
  },
];

const REPLY_POLICY_OPTIONS: CustomSelectOption<'everyone' | 'followers' | 'nobody'>[] = [
  {
    value: 'everyone',
    label: 'Mọi người',
    shortLabel: 'Bình luận: Mọi người',
    description: 'Bất kỳ ai cũng có thể trả lời',
    icon: 'fa-regular fa-comment-dots',
  },
  {
    value: 'followers',
    label: 'Người theo dõi',
    shortLabel: 'Bình luận: Người theo dõi',
    description: 'Chỉ người theo dõi bạn được trả lời',
    icon: 'fa-solid fa-user-check',
  },
  {
    value: 'nobody',
    label: 'Tắt bình luận',
    shortLabel: 'Tắt bình luận',
    description: 'Không ai có thể bình luận bài này',
    icon: 'fa-solid fa-comment-slash',
  },
];

const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  user,
  onPostCreated,
}) => {
  const [content, setContent] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);

  // Poll creator states (Task 7.2)
  const [showPoll, setShowPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationHours, setPollDurationHours] = useState<number>(24);

  const [privacy, setPrivacy] = useState<'public' | 'followers'>('public');
  const [replyPolicy, setReplyPolicy] = useState<'everyone' | 'followers' | 'nobody'>('everyone');
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [minScheduleDateTime, setMinScheduleDateTime] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const localDraftKey = user?._id ? `bchat_post_draft_${user._id}` : null;
  const [wasOpen, setWasOpen] = useState(false);

  if (isOpen && !wasOpen) {
    setWasOpen(true);
    if (localDraftKey && !content.trim()) {
      try {
        const saved = localStorage.getItem(localDraftKey);
        if (saved) {
          setContent(saved);
        }
      } catch {
        // ignore storage quota/privacy mode errors
      }
    }
  } else if (!isOpen && wasOpen) {
    setWasOpen(false);
  }

  useEffect(() => {
    if (!localDraftKey) return;
    const timer = window.setTimeout(() => {
      try {
        if (content.trim()) {
          localStorage.setItem(localDraftKey, content);
        } else {
          localStorage.removeItem(localDraftKey);
        }
      } catch {
        // ignore storage errors
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [content, localDraftKey]);

  const mention = useMentionAutocomplete({
    value: content,
    onChange: setContent,
    inputRef: textareaRef,
  });

  const {
    preview: linkPreview,
    dismissCurrent: dismissLinkPreview,
    resetPreview: resetLinkPreview,
  } = useLinkPreview(content, isOpen && images.length === 0 && !videoFile);

  if (!isOpen) return null;

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      setImages((prev) => [...prev, ...filesArray]);

      const newPreviews = filesArray.map((file) => URL.createObjectURL(file));
      setImagePreviews((prev) => [...prev, ...newPreviews]);
      e.target.value = '';
    }
  };

  const removeImage = (index: number) => {
    const targetPreview = imagePreviews[index];
    if (targetPreview) URL.revokeObjectURL(targetPreview);
    setImages((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (!selected) return;

    if (!ALLOWED_VIDEO_TYPES.has(selected.type)) {
      toast.error('Chỉ hỗ trợ định dạng video MP4, WebM, MOV hoặc OGG.');
      return;
    }
    if (selected.size > MAX_VIDEO_BYTES) {
      toast.error('Video vượt quá giới hạn tối đa 25MB.');
      return;
    }

    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoFile(selected);
    setVideoPreview(URL.createObjectURL(selected));
  };

  const removeVideo = () => {
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoFile(null);
    setVideoPreview(null);
  };

  const handleTogglePoll = () => {
    setShowPoll((prev) => {
      if (prev) {
        setPollOptions(['', '']);
        setPollDurationHours(24);
      }
      return !prev;
    });
  };

  const handlePollOptionChange = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((opt, idx) => (idx === index ? value : opt)));
  };

  const handleAddPollOption = () => {
    if (pollOptions.length >= 4) return;
    setPollOptions((prev) => [...prev, '']);
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const cleanedPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
  const hasValidPoll = showPoll && cleanedPollOptions.length >= 2;
  const canSubmit = Boolean(content.trim() || images.length > 0 || videoFile || hasValidPoll);

  const handleToggleSchedule = () => {
    if (showSchedule) {
      setShowSchedule(false);
      setScheduledAt('');
      return;
    }
    const minDate = new Date(Date.now() + 2 * 60 * 1000);
    const defaultDate = new Date(Date.now() + 60 * 60 * 1000);
    setMinScheduleDateTime(toLocalDatetimeInputValue(minDate));
    setScheduledAt(toLocalDatetimeInputValue(defaultDate));
    setShowSchedule(true);
  };

  const handleSubmit = async (mode: 'published' | 'draft' | 'scheduled' = 'published') => {
    if (!canSubmit) return;
    if (showPoll && cleanedPollOptions.length < 2) {
      toast.warning('Cuộc bình chọn cần ít nhất 2 lựa chọn.');
      return;
    }

    let scheduledIso: string | undefined;
    if (mode === 'scheduled') {
      const parsed = scheduledAt ? new Date(scheduledAt) : null;
      if (!parsed || Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        toast.warning('Vui lòng chọn thời gian hẹn giờ trong tương lai.');
        return;
      }
      scheduledIso = parsed.toISOString();
    }

    setIsLoading(true);
    try {
      let imageUrls: string[] = [];
      const mediaItems: Array<{ url: string; type: 'image' | 'video' }> = [];

      // 1. Upload images to Cloudinary (if any)
      if (images.length > 0) {
        setUploadStatus('Đang tải ảnh...');
        const formData = new FormData();
        images.forEach((image) => {
          formData.append('images', image);
        });
        const res = await api.post('/api/uploads/multiple', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        imageUrls = res.data.imageUrls || [];
        imageUrls.forEach((url) => mediaItems.push({ url, type: 'image' }));
      }

      // 2. Upload short video to Cloudinary (if any)
      if (videoFile) {
        setUploadStatus('Đang tải video...');
        const videoForm = new FormData();
        videoForm.append('video', videoFile);
        const videoRes = await api.post('/api/uploads/video', videoForm, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (videoRes.data?.videoUrl) {
          mediaItems.push({ url: videoRes.data.videoUrl, type: 'video' });
        }
      }

      // 3. Create Post
      setUploadStatus(
        mode === 'draft'
          ? 'Đang lưu nháp...'
          : mode === 'scheduled'
            ? 'Đang lên lịch...'
            : 'Đang đăng bài...'
      );
      const payload: Record<string, unknown> = {
        content,
        images: imageUrls,
        media: mediaItems,
        privacy,
        replyPolicy,
        status: mode,
      };

      if (scheduledIso) {
        payload.scheduledAt = scheduledIso;
      }

      if (showPoll && cleanedPollOptions.length >= 2) {
        payload.poll = {
          options: cleanedPollOptions,
          durationHours: pollDurationHours,
        };
      }

      if (linkPreview) {
        payload.linkPreview = linkPreview;
      }

      await api.post('/api/posts', payload);

      // 4. Cleanup and Close
      if (localDraftKey) {
        try {
          localStorage.removeItem(localDraftKey);
        } catch {
          // ignore
        }
      }
      imagePreviews.forEach((url) => URL.revokeObjectURL(url));
      if (videoPreview) URL.revokeObjectURL(videoPreview);
      setContent('');
      resetLinkPreview();
      setImages([]);
      setImagePreviews([]);
      setVideoFile(null);
      setVideoPreview(null);
      setShowPoll(false);
      setPollOptions(['', '']);
      setPollDurationHours(24);
      setShowSchedule(false);
      setScheduledAt('');
      setPrivacy('public');
      setReplyPolicy('everyone');
      toast.success(
        mode === 'draft'
          ? 'Đã lưu vào Bản nháp trên trang cá nhân!'
          : mode === 'scheduled'
            ? 'Đã lên lịch đăng bài thành công!'
            : 'Đăng bài viết thành công!'
      );
      if (mode === 'published') {
        onPostCreated();
      }
      onClose();
    } catch (error: unknown) {
      console.error('Error creating post:', error);
      toast.error(getApiErrorMessage(error, 'Không thể xử lý bài viết. Vui lòng thử lại.'));
    } finally {
      setIsLoading(false);
      setUploadStatus('');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Tạo bài viết</h3>
          <button type="button" className="close-button" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="user-info">
          <img src={user?.avatar} alt="Avatar" className="avatar" />
          <div>
            <div className="username">{user?.fullname}</div>
            <div className="post-policy-row">
              <CustomSelect
                value={privacy}
                options={PRIVACY_OPTIONS}
                onChange={setPrivacy}
                menuTitle="Ai có thể xem bài viết?"
                title="Ai có thể xem bài viết"
                placement="bottom-left"
              />
              <CustomSelect
                value={replyPolicy}
                options={REPLY_POLICY_OPTIONS}
                onChange={setReplyPolicy}
                menuTitle="Ai có thể bình luận?"
                title="Ai có thể bình luận"
                placement="bottom-left"
              />
            </div>
          </div>
        </div>

        <div className="mentionInputAnchor">
          <textarea
            ref={textareaRef}
            className="post-input"
            placeholder={`Bạn đang nghĩ gì, ${user?.fullname}? (Hỗ trợ #hashtag và @mention)`}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              mention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
            }}
            onClick={(e) => mention.syncMentionFromCursor(content, e.currentTarget.selectionStart)}
            onKeyUp={(e) => {
              if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
              mention.syncMentionFromCursor(e.currentTarget.value, e.currentTarget.selectionStart);
            }}
            onKeyDown={(e) => {
              mention.handleKeyDown(e);
            }}
            onBlur={() => setTimeout(mention.closeMention, 120)}
          />
          <MentionSuggestionsPopover
            isOpen={mention.isOpen}
            query={mention.query}
            suggestions={mention.suggestions}
            isLoading={mention.isLoading}
            highlightedIndex={mention.highlightedIndex}
            onHoverIndex={mention.setHighlightedIndex}
            onSelect={mention.selectMentionUser}
            placement="bottom"
          />
        </div>

        {linkPreview && <LinkPreviewCard preview={linkPreview} onDismiss={dismissLinkPreview} />}

        {imagePreviews.length > 0 && (
          <div className="image-preview-container">
            {imagePreviews.map((preview, index) => (
              <div key={index} className="preview-item">
                <img src={preview} alt="Preview" />
                <button type="button" className="remove-image" onClick={() => removeImage(index)}>
                  &times;
                </button>
              </div>
            ))}
          </div>
        )}

        {videoPreview && (
          <div className="video-preview-wrapper">
            <video
              src={videoPreview}
              controls
              playsInline
              preload="metadata"
              className="video-preview-player"
            />
            <div className="video-preview-bar">
              <span className="video-file-meta">
                <i className="fa-solid fa-film"></i>
                {videoFile?.name} ({((videoFile?.size || 0) / (1024 * 1024)).toFixed(1)} MB)
              </span>
              <button type="button" className="remove-video-btn" onClick={removeVideo}>
                Xóa video
              </button>
            </div>
          </div>
        )}

        {showPoll && (
          <PostPollCreator
            pollOptions={pollOptions}
            pollDurationHours={pollDurationHours}
            onOptionChange={handlePollOptionChange}
            onAddOption={handleAddPollOption}
            onRemoveOption={handleRemovePollOption}
            onDurationChange={setPollDurationHours}
            onClose={handleTogglePoll}
          />
        )}

        {showSchedule && (
          <PostScheduleBar
            scheduledAt={scheduledAt}
            minDateTime={minScheduleDateTime}
            onChange={setScheduledAt}
            onClear={() => {
              setShowSchedule(false);
              setScheduledAt('');
            }}
          />
        )}

        <div className="modal-footer">
          <div className="footer-tools">
            <div className="upload-btn" title="Thêm hình ảnh">
              <label htmlFor="image-upload">
                <i className="fa-regular fa-image"></i>
              </label>
              <input
                type="file"
                id="image-upload"
                multiple
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleImageChange}
                ref={fileInputRef}
              />
            </div>
            <div className="upload-btn video-upload-btn" title="Thêm video ngắn (tối đa 25MB)">
              <label htmlFor="video-upload">
                <i className="fa-solid fa-film"></i>
              </label>
              <input
                type="file"
                id="video-upload"
                accept="video/mp4,video/webm,video/quicktime,video/ogg"
                style={{ display: 'none' }}
                onChange={handleVideoChange}
                ref={videoInputRef}
              />
            </div>
            <button
              type="button"
              className={`poll-toggle-tool ${showPoll ? 'active' : ''}`}
              onClick={handleTogglePoll}
              title="Tạo cuộc bình chọn (Poll)"
              aria-label="Tạo cuộc bình chọn"
            >
              <i className="fa-solid fa-square-poll-horizontal"></i>
            </button>
            <button
              type="button"
              className={`poll-toggle-tool schedule-toggle-tool ${showSchedule ? 'active' : ''}`}
              onClick={handleToggleSchedule}
              title="Hẹn giờ đăng bài"
              aria-label="Hẹn giờ đăng bài"
            >
              <i className="fa-regular fa-clock"></i>
            </button>
            <EmojiPickerButton
              placement="top-left"
              ariaLabel="Chèn emoji vào bài viết"
              onSelect={(emoji) =>
                insertEmojiAtCursor(textareaRef.current, content, emoji, setContent)
              }
            />
          </div>
          <div className="modal-footer-actions">
            <button
              type="button"
              className="post-draft-btn"
              onClick={() => void handleSubmit('draft')}
              disabled={isLoading || !canSubmit}
            >
              Lưu nháp
            </button>
            <button
              type="button"
              className="post-submit-btn"
              onClick={() => void handleSubmit(showSchedule ? 'scheduled' : 'published')}
              disabled={isLoading || !canSubmit}
            >
              {isLoading ? uploadStatus || 'Đang xử lý...' : showSchedule ? 'Lên lịch' : 'Đăng bài'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreatePostModal;
