import React, { useState, useRef } from 'react';
import api from '../../api/axios';
import { CreatePostModalProps } from './types';
import EmojiPickerButton, { insertEmojiAtCursor } from '../EmojiPicker/EmojiPickerButton';
import { toast } from '../../stores/toastStore';
import './createPostModal.scss';

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']);

const CreatePostModal: React.FC<CreatePostModalProps> = ({ isOpen, onClose, user, onPostCreated }) => {
    const [content, setContent] = useState('');
    const [images, setImages] = useState<File[]>([]);
    const [imagePreviews, setImagePreviews] = useState<string[]>([]);
    const [videoFile, setVideoFile] = useState<File | null>(null);
    const [videoPreview, setVideoPreview] = useState<string | null>(null);

    // Poll creator states (Task 7.2)
    const [showPoll, setShowPoll] = useState(false);
    const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
    const [pollDurationHours, setPollDurationHours] = useState<number>(24);

    const [privacy, setPrivacy] = useState('public');
    const [replyPolicy, setReplyPolicy] = useState<'everyone' | 'followers' | 'nobody'>('everyone');
    const [isLoading, setIsLoading] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<string>('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const videoInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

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

    const handleSubmit = async () => {
        if (!canSubmit) return;
        if (showPoll && cleanedPollOptions.length < 2) {
            toast.warning('Cuộc bình chọn cần ít nhất 2 lựa chọn.');
            return;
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
            setUploadStatus('Đang đăng bài...');
            const payload: Record<string, any> = {
                content,
                images: imageUrls,
                media: mediaItems,
                privacy,
                replyPolicy,
            };

            if (showPoll && cleanedPollOptions.length >= 2) {
                payload.poll = {
                    options: cleanedPollOptions,
                    durationHours: pollDurationHours,
                };
            }

            await api.post('/api/posts', payload);

            // 4. Cleanup and Close
            imagePreviews.forEach((url) => URL.revokeObjectURL(url));
            if (videoPreview) URL.revokeObjectURL(videoPreview);
            setContent('');
            setImages([]);
            setImagePreviews([]);
            setVideoFile(null);
            setVideoPreview(null);
            setShowPoll(false);
            setPollOptions(['', '']);
            setPollDurationHours(24);
            setPrivacy('public');
            setReplyPolicy('everyone');
            toast.success('Đăng bài viết thành công!');
            onPostCreated();
            onClose();
        } catch (error: any) {
            console.error('Error creating post:', error);
            const serverMsg =
                error?.response?.data?.error ||
                error?.response?.data?.message ||
                'Không thể đăng bài viết. Vui lòng thử lại.';
            toast.error(serverMsg);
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
                    <button type="button" className="close-button" onClick={onClose}>&times;</button>
                </div>

                <div className="user-info">
                    <img src={user?.avatar} alt="Avatar" className="avatar" />
                    <div>
                        <div className="username">{user?.fullname}</div>
                        <div className="post-policy-row">
                            <select
                                className="privacy-selector"
                                value={privacy}
                                onChange={(e) => setPrivacy(e.target.value)}
                                title="Ai có thể xem bài viết"
                            >
                                <option value="public">Công khai</option>
                                <option value="followers">Người theo dõi</option>
                            </select>
                            <select
                                className="privacy-selector reply-policy-selector"
                                value={replyPolicy}
                                onChange={(e) => setReplyPolicy(e.target.value as 'everyone' | 'followers' | 'nobody')}
                                title="Ai có thể bình luận"
                            >
                                <option value="everyone">Bình luận: Mọi người</option>
                                <option value="followers">Bình luận: Người theo dõi</option>
                                <option value="nobody">Tắt bình luận</option>
                            </select>
                        </div>
                    </div>
                </div>

                <textarea
                    ref={textareaRef}
                    className="post-input"
                    placeholder={`Bạn đang nghĩ gì, ${user?.fullname}? (Hỗ trợ #hashtag và @mention)`}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                />

                {imagePreviews.length > 0 && (
                    <div className="image-preview-container">
                        {imagePreviews.map((preview, index) => (
                            <div key={index} className="preview-item">
                                <img src={preview} alt="Preview" />
                                <button type="button" className="remove-image" onClick={() => removeImage(index)}>&times;</button>
                            </div>
                        ))}
                    </div>
                )}

                {videoPreview && (
                    <div className="video-preview-wrapper">
                        <video src={videoPreview} controls playsInline preload="metadata" className="video-preview-player" />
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
                    <div className="poll-creator-box">
                        <div className="poll-creator-header">
                            <span>
                                <i className="fa-solid fa-square-poll-horizontal"></i> Tạo cuộc bình chọn
                            </span>
                            <button type="button" className="poll-close-btn" onClick={handleTogglePoll}>
                                Gỡ bình chọn
                            </button>
                        </div>
                        <div className="poll-options-list">
                            {pollOptions.map((option, idx) => (
                                <div className="poll-option-row" key={`poll-opt-${idx}`}>
                                    <input
                                        type="text"
                                        maxLength={100}
                                        placeholder={`Lựa chọn ${idx + 1}${idx < 2 ? ' (bắt buộc)' : ' (tùy chọn)'}`}
                                        value={option}
                                        onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                                    />
                                    {pollOptions.length > 2 && (
                                        <button
                                            type="button"
                                            className="poll-remove-opt"
                                            aria-label="Xóa lựa chọn"
                                            onClick={() => handleRemovePollOption(idx)}
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                        <div className="poll-creator-footer">
                            {pollOptions.length < 4 ? (
                                <button type="button" className="poll-add-opt-btn" onClick={handleAddPollOption}>
                                    <i className="fa-solid fa-plus"></i> Thêm lựa chọn
                                </button>
                            ) : (
                                <span className="poll-limit-note">Tối đa 4 lựa chọn</span>
                            )}
                            <select
                                className="poll-duration-select"
                                value={pollDurationHours}
                                onChange={(e) => setPollDurationHours(Number(e.target.value))}
                            >
                                <option value={24}>Thời hạn: 1 ngày</option>
                                <option value={72}>Thời hạn: 3 ngày</option>
                                <option value={168}>Thời hạn: 7 ngày</option>
                            </select>
                        </div>
                    </div>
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
                        <EmojiPickerButton
                            placement="top-left"
                            ariaLabel="Chèn emoji vào bài viết"
                            onSelect={(emoji) =>
                                insertEmojiAtCursor(textareaRef.current, content, emoji, setContent)
                            }
                        />
                    </div>
                    <button
                        type="button"
                        className="post-submit-btn"
                        onClick={handleSubmit}
                        disabled={isLoading || !canSubmit}
                    >
                        {isLoading ? (uploadStatus || 'Đang đăng...') : 'Đăng bài'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CreatePostModal;
