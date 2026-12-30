import React, { useRef, useState } from 'react';
import api from '../../api/axios';
import { StoryItem } from '../../types/story';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const STORY_BG_PRESETS = [
  'linear-gradient(135deg, #1f1f1f 0%, #3a2d0a 100%)',
  'linear-gradient(135deg, #422006 0%, #eab308 100%)',
  'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)',
  'linear-gradient(135deg, #3b0764 0%, #be185d 100%)',
  'linear-gradient(135deg, #064e3b 0%, #0d9488 100%)',
  'linear-gradient(135deg, #18181b 0%, #3f3f46 100%)',
];

const MAX_STORY_VIDEO_BYTES = 25 * 1024 * 1024;

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (story: StoryItem) => void;
}

const CreateStoryModal: React.FC<CreateStoryModalProps> = ({ isOpen, onClose, onCreated }) => {
  const [mode, setMode] = useState<'text' | 'media'>('text');
  const [caption, setCaption] = useState('');
  const [backgroundColor, setBackgroundColor] = useState(STORY_BG_PRESETS[0]);
  const [privacy, setPrivacy] = useState<'public' | 'followers'>('public');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setCaption('');
    setMediaFile(null);
    setMediaPreview(null);
    setMode('text');
    setBackgroundColor(STORY_BG_PRESETS[0]);
    setPrivacy('public');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isVideo = file.type.startsWith('video/');
    if (isVideo && file.size > MAX_STORY_VIDEO_BYTES) {
      toast.error('Video story tối đa 25MB.');
      return;
    }

    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(file);
    setMediaKind(isVideo ? 'video' : 'image');
    setMediaPreview(URL.createObjectURL(file));
    setMode('media');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (mode === 'text' && !caption.trim()) {
      toast.warning('Vui lòng nhập nội dung cho tin chữ.');
      return;
    }
    if (mode === 'media' && !mediaFile) {
      toast.warning('Vui lòng chọn ảnh hoặc video.');
      return;
    }

    setIsSubmitting(true);
    try {
      let mediaUrl = '';
      let mediaType: 'image' | 'video' | 'text' = 'text';

      if (mode === 'media' && mediaFile) {
        const formData = new FormData();
        if (mediaKind === 'video') {
          formData.append('video', mediaFile);
          const upRes = await api.post('/api/uploads/video', formData);
          mediaUrl = upRes.data?.videoUrl || '';
          mediaType = 'video';
        } else {
          formData.append('image', mediaFile);
          const upRes = await api.post('/api/uploads/upload', formData);
          mediaUrl = upRes.data?.imageUrl || '';
          mediaType = 'image';
        }
      }

      const res = await api.post('/api/stories', {
        mediaUrl,
        mediaType,
        caption: caption.trim(),
        backgroundColor,
        privacy,
      });

      if (res.data?.data) {
        onCreated(res.data.data);
      }
      toast.success('Đã đăng tin 24h thành công!');
      handleClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể đăng tin lúc này.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="storyModalOverlay" onClick={handleClose}>
      <div className="createStoryCard" onClick={(e) => e.stopPropagation()}>
        <div className="createStoryHeader">
          <h3>
            <i className="fa-solid fa-bolt" /> Tạo tin 24 giờ
          </h3>
          <button type="button" onClick={handleClose} aria-label="Đóng">
            ×
          </button>
        </div>

        <div className="createStoryModeTabs">
          <button
            type="button"
            className={mode === 'text' ? 'active' : ''}
            onClick={() => setMode('text')}
          >
            <i className="fa-solid fa-font" /> Tin chữ
          </button>
          <button
            type="button"
            className={mode === 'media' ? 'active' : ''}
            onClick={() => {
              setMode('media');
              if (!mediaFile) fileInputRef.current?.click();
            }}
          >
            <i className="fa-regular fa-image" /> Ảnh / Video
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="createStoryForm">
          <div
            className="storyPreviewCanvas"
            style={{ background: mode === 'text' ? backgroundColor : '#111' }}
          >
            {mode === 'media' && mediaPreview ? (
              mediaKind === 'video' ? (
                <video
                  src={mediaPreview}
                  className="storyPreviewMedia"
                  muted
                  loop
                  autoPlay
                  playsInline
                />
              ) : (
                <img src={mediaPreview} alt="Story preview" className="storyPreviewMedia" />
              )
            ) : mode === 'media' ? (
              <button
                type="button"
                className="storyPickMediaPrompt"
                onClick={() => fileInputRef.current?.click()}
              >
                <i className="fa-solid fa-cloud-arrow-up" />
                <span>Chọn ảnh hoặc video ngắn (≤ 25MB)</span>
              </button>
            ) : (
              <p className="storyPreviewText">
                {caption.trim() || 'Nhập suy nghĩ của bạn... Tin sẽ tự biến mất sau 24 giờ.'}
              </p>
            )}

            {mode === 'media' && caption.trim() && (
              <div className="storyPreviewCaptionOverlay">{caption}</div>
            )}
          </div>

          {mode === 'text' && (
            <div className="storyBgSwatches">
              {STORY_BG_PRESETS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  className={`bgSwatch ${backgroundColor === bg ? 'selected' : ''}`}
                  style={{ background: bg }}
                  onClick={() => setBackgroundColor(bg)}
                  aria-label="Chọn màu nền"
                />
              ))}
            </div>
          )}

          {mode === 'media' && mediaFile && (
            <button
              type="button"
              className="storyChangeMediaBtn"
              onClick={() => fileInputRef.current?.click()}
            >
              Đổi ảnh / video khác
            </button>
          )}

          <textarea
            className="storyCaptionInput"
            rows={2}
            maxLength={300}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={
              mode === 'text'
                ? 'Viết nội dung tin (tối đa 300 ký tự)...'
                : 'Thêm chú thích (tùy chọn)...'
            }
          />

          <div className="createStoryFooter">
            <select
              className="storyPrivacySelect"
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value === 'followers' ? 'followers' : 'public')}
            >
              <option value="public">Công khai (24h)</option>
              <option value="followers">Chỉ người theo dõi</option>
            </select>

            <button type="submit" className="storySubmitBtn" disabled={isSubmitting}>
              {isSubmitting ? 'Đang đăng...' : 'Đăng tin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateStoryModal;
