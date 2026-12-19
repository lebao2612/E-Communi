import './changeprofile.scss';
import { useHomeLogic } from '../../scripts/home';
import { useAuthStore } from '../../stores/authStore';
import { toast } from '../../stores/toastStore';
import { hasCustomCoverImage } from '../../utils/coverHelper';
import { SocialLinkItem } from '../../types/user';
import api from '../../api/axios';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

const MAX_BIO_LENGTH = 160;
const MAX_SOCIAL_LINKS = 5;

const detectPlatformFromUrl = (url: string): string => {
    const lower = url.toLowerCase();
    if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'facebook';
    if (lower.includes('instagram.com')) return 'instagram';
    if (lower.includes('github.com')) return 'github';
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
    if (lower.includes('twitter.com') || lower.includes('x.com')) return 'x';
    if (lower.includes('linkedin.com')) return 'linkedin';
    if (lower.includes('tiktok.com')) return 'tiktok';
    return 'website';
};

const ChangeProfile = () => {
    const { user } = useHomeLogic();
    const setAuthUser = useAuthStore((state) => state.setUser);
    const navigate = useNavigate();

    const [newFullName, setNewFullName] = useState(user?.fullname || '');
    const [newUserName, setNewUserName] = useState(user?.username || '');
    const [newUserBio, setNewUserBio] = useState(user?.bio || '');
    const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
    const [newLinkUrl, setNewLinkUrl] = useState('');

    // Pending local previews — only uploaded & saved when clicking "Lưu thay đổi"
    const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
    const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
    const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
    const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (user) {
            setNewFullName(user.fullname || '');
            setNewUserName(user.username || '');
            setNewUserBio(user.bio || '');
            const existingLinks = Array.isArray(user.socialLinks)
                ? user.socialLinks
                    .map((item) =>
                        typeof item === 'string'
                            ? { platform: detectPlatformFromUrl(item), url: item }
                            : item
                    )
                    .filter((item): item is SocialLinkItem => Boolean(item && item.url))
                : [];
            setSocialLinks(existingLinks);
        }
    }, [user]);

    useEffect(() => {
        return () => {
            if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
            if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
        };
    }, [avatarPreviewUrl, coverPreviewUrl]);

    const handleCancel = useCallback(() => {
        if (isSaving) return;
        if (window.history.length > 1) {
            navigate(-1);
        } else if (user?.username) {
            navigate(`/${user.username}`);
        } else {
            navigate('/');
        }
    }, [isSaving, navigate, user?.username]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                handleCancel();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleCancel]);

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const coverInputRef = useRef<HTMLInputElement>(null);

    const handleSelectAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
        setPendingAvatarFile(file);
        setAvatarPreviewUrl(URL.createObjectURL(file));
    };

    const handleSelectCover = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
        setPendingCoverFile(file);
        setCoverPreviewUrl(URL.createObjectURL(file));
    };

    const uploadSingleImage = async (file: File): Promise<string> => {
        const formData = new FormData();
        formData.append('image', file);
        const res = await api.post('/api/uploads/upload', formData);
        return res.data.imageUrl;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving || !user) return;

        const trimmedFullname = newFullName.trim();
        if (!trimmedFullname) {
            toast.warning('Họ và tên không được để trống.');
            return;
        }

        setIsSaving(true);
        try {
            const payload: Record<string, any> = {
                fullname: trimmedFullname,
                bio: newUserBio.trim(),
                socialLinks,
            };

            if (pendingAvatarFile) {
                payload.avatar = await uploadSingleImage(pendingAvatarFile);
            }
            if (pendingCoverFile) {
                payload.coverImage = await uploadSingleImage(pendingCoverFile);
            }

            const res = await api.patch('/api/users/me', payload);
            setAuthUser({ ...user, ...(res.data || {}), ...payload });
            toast.success('Cập nhật hồ sơ thành công!');
            navigate(`/${user.username}`);
        } catch (err: any) {
            console.error('Update profile failed:', err);
            toast.error(
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                'Không thể cập nhật hồ sơ. Vui lòng thử lại.'
            );
        } finally {
            setIsSaving(false);
        }
    };

    const hasPendingMedia = Boolean(pendingAvatarFile || pendingCoverFile);

    return (
        <div className="change-profile">
            <form className="edit-profile-card" onSubmit={handleSubmit}>
                {/* Top Card Header Bar — Close button sits cleanly outside cover */}
                <div className="edit-card-topbar">
                    <div className="topbar-title-group">
                        <h2>Chỉnh sửa hồ sơ</h2>
                        <p>Cập nhật ảnh bìa, ảnh đại diện và thông tin cá nhân</p>
                    </div>
                    <button
                        type="button"
                        className="topbar-close-btn"
                        onClick={handleCancel}
                        disabled={isSaving}
                        title="Thoát không lưu (Esc)"
                        aria-label="Thoát không lưu"
                    >
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>

                {/* Facebook-style Cover + Overlapping Avatar Preview */}
                <div className="edit-profile-hero">
                    <div className="hero-cover-box">
                        {coverPreviewUrl || hasCustomCoverImage(user?.coverImage) ? (
                            <img
                                className="hero-cover-img"
                                src={coverPreviewUrl || user?.coverImage}
                                alt="Ảnh bìa"
                            />
                        ) : (
                            <div className="hero-cover-img defaultCoverGradient" aria-label="Ảnh bìa mặc định" />
                        )}
                        <div className="hero-cover-scrim" />
                        <input
                            type="file"
                            ref={coverInputRef}
                            style={{ display: 'none' }}
                            onChange={handleSelectCover}
                            accept="image/*"
                        />
                        <button
                            type="button"
                            className="hero-cover-btn"
                            disabled={isSaving}
                            onClick={() => coverInputRef.current?.click()}
                        >
                            <i className="fa-solid fa-camera"></i>
                            <span>Thay đổi ảnh bìa</span>
                        </button>
                    </div>

                    <div className="hero-identity-row">
                        <div
                            className="hero-avatar-wrap"
                            onClick={() => !isSaving && avatarInputRef.current?.click()}
                            title="Bấm để thay đổi ảnh đại diện"
                        >
                            <img
                                className="hero-avatar-img"
                                src={avatarPreviewUrl || user?.avatar}
                                alt="Ảnh đại diện"
                            />
                            <div className="hero-avatar-hover">
                                <i className="fa-solid fa-camera"></i>
                            </div>
                            <span className="hero-avatar-badge">
                                <i className="fa-solid fa-camera"></i>
                            </span>
                            <input
                                type="file"
                                ref={avatarInputRef}
                                style={{ display: 'none' }}
                                onChange={handleSelectAvatar}
                                accept="image/*"
                            />
                        </div>

                        <div className="hero-name-preview">
                            <h3>{newFullName.trim() || user?.fullname || 'Tên hiển thị'}</h3>
                            <span>@{newUserName}</span>
                            {hasPendingMedia && (
                                <span className="unsaved-media-pill">
                                    <i className="fa-solid fa-circle"></i> Đang xem trước ảnh mới
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Form Fields */}
                <div className="edit-profile-fields">
                    <div className="fields-row-2col">
                        <div className="field-group">
                            <label htmlFor="fullname">Họ và tên</label>
                            <input
                                id="fullname"
                                type="text"
                                placeholder="Nhập họ và tên của bạn"
                                value={newFullName}
                                onChange={(e) => setNewFullName(e.target.value)}
                            />
                        </div>

                        <div className="field-group">
                            <label htmlFor="username">Tên người dùng</label>
                            <div className="readonly-input-wrap">
                                <span className="at-prefix">@</span>
                                <input
                                    id="username"
                                    type="text"
                                    value={newUserName}
                                    disabled
                                    title="Username không thể thay đổi"
                                />
                                <i className="fa-solid fa-lock lock-icon" title="Cố định"></i>
                            </div>
                        </div>
                    </div>

                    <div className="field-group">
                        <div className="field-label-bar">
                            <label htmlFor="bio">Tiểu sử (Bio)</label>
                            <span className="char-counter">
                                {newUserBio.length} / {MAX_BIO_LENGTH}
                            </span>
                        </div>
                        <textarea
                            id="bio"
                            rows={2}
                            maxLength={MAX_BIO_LENGTH}
                            placeholder="Giới thiệu ngắn gọn về bản thân bạn..."
                            value={newUserBio}
                            onChange={(e) => setNewUserBio(e.target.value)}
                        />
                    </div>

                    <div className="field-group">
                        <div className="field-label-bar">
                            <label htmlFor="social-link-input">Liên kết mạng xã hội</label>
                            <span className="char-counter">{socialLinks.length} / {MAX_SOCIAL_LINKS}</span>
                        </div>
                        <div className="social-links-input-row">
                            <input
                                id="social-link-input"
                                type="url"
                                placeholder="https://github.com/username hoặc https://facebook.com/..."
                                value={newLinkUrl}
                                disabled={socialLinks.length >= MAX_SOCIAL_LINKS}
                                onChange={(e) => setNewLinkUrl(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const trimmed = newLinkUrl.trim();
                                        if (!/^https?:\/\/.+/i.test(trimmed)) {
                                            toast.warning('Liên kết cần bắt đầu bằng http:// hoặc https://');
                                            return;
                                        }
                                        if (socialLinks.length < MAX_SOCIAL_LINKS) {
                                            setSocialLinks((prev) => [...prev, { platform: detectPlatformFromUrl(trimmed), url: trimmed }]);
                                            setNewLinkUrl('');
                                        }
                                    }
                                }}
                            />
                            <button
                                type="button"
                                className="btn-add-social"
                                disabled={socialLinks.length >= MAX_SOCIAL_LINKS || !newLinkUrl.trim()}
                                onClick={() => {
                                    const trimmed = newLinkUrl.trim();
                                    if (!/^https?:\/\/.+/i.test(trimmed)) {
                                        toast.warning('Liên kết cần bắt đầu bằng http:// hoặc https://');
                                        return;
                                    }
                                    setSocialLinks((prev) => [...prev, { platform: detectPlatformFromUrl(trimmed), url: trimmed }]);
                                    setNewLinkUrl('');
                                }}
                            >
                                Thêm
                            </button>
                        </div>
                        {socialLinks.length > 0 && (
                            <div className="social-links-chips">
                                {socialLinks.map((item, idx) => (
                                    <span className="social-link-chip" key={`${item.url}-${idx}`}>
                                        <span className="chip-url">
                                            {item.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                                        </span>
                                        <button
                                            type="button"
                                            aria-label="Xóa liên kết"
                                            onClick={() => setSocialLinks((prev) => prev.filter((_, i) => i !== idx))}
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="edit-card-footer">
                    <span className="esc-shortcut-hint">
                        Nhấn <kbd>Esc</kbd> để thoát không lưu
                    </span>
                    <div className="footer-btn-group">
                        <button
                            type="button"
                            className="btn-cancel"
                            onClick={handleCancel}
                            disabled={isSaving}
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            className="btn-save"
                            disabled={isSaving}
                        >
                            {isSaving ? (
                                <>
                                    <i className="fa-solid fa-spinner fa-spin"></i>
                                    <span>Đang lưu...</span>
                                </>
                            ) : (
                                <>
                                    <i className="fa-solid fa-check"></i>
                                    <span>Lưu thay đổi</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default ChangeProfile;
