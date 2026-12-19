import React from 'react';
import { useNavigate } from 'react-router-dom';
import './NotFoundState.scss';

export type NotFoundEntityType = 'user' | 'post' | 'hashtag' | 'page';

interface NotFoundStateProps {
    type?: NotFoundEntityType;
    targetLabel?: string;
    title?: string;
    description?: string;
    showBackButton?: boolean;
    compact?: boolean;
}

const ENTITY_DEFAULTS: Record<
    NotFoundEntityType,
    { icon: string; badge: string; title: string; description: (label?: string) => string }
> = {
    user: {
        icon: 'fa-solid fa-user-slash',
        badge: 'Tài khoản không khả dụng',
        title: 'Người dùng không tồn tại',
        description: (label) =>
            label
                ? `Tài khoản ${label} không tồn tại, đã đổi tên người dùng hoặc không còn khả dụng.`
                : 'Tài khoản bạn tìm kiếm không tồn tại, đã đổi tên người dùng hoặc đã bị xóa.',
    },
    post: {
        icon: 'fa-solid fa-file-circle-xmark',
        badge: 'Nội dung không khả dụng',
        title: 'Bài viết không tồn tại',
        description: () =>
            'Bài viết này không tồn tại, đã bị tác giả xóa hoặc bạn không có quyền xem nội dung này.',
    },
    hashtag: {
        icon: 'fa-solid fa-hashtag',
        badge: 'Chủ đề không khả dụng',
        title: 'Không tìm thấy chủ đề',
        description: (label) =>
            label
                ? `Chủ đề ${label} chưa có bài viết công khai nào hoặc không hợp lệ.`
                : 'Chủ đề bạn đang tìm kiếm không tồn tại.',
    },
    page: {
        icon: 'fa-solid fa-compass',
        badge: '404 • Không tìm thấy',
        title: 'Trang không tồn tại',
        description: () =>
            'Đường dẫn bạn truy cập không hợp lệ hoặc nội dung đã được di chuyển.',
    },
};

const NotFoundState: React.FC<NotFoundStateProps> = ({
    type = 'page',
    targetLabel,
    title,
    description,
    showBackButton = true,
    compact = false,
}) => {
    const navigate = useNavigate();
    const config = ENTITY_DEFAULTS[type];

    const handleGoBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate('/');
        }
    };

    return (
        <div className={`notFoundPage ${compact ? 'isCompact' : ''}`} role="status" aria-live="polite">
            <div className="notFoundCanvas">
                {/* Dimmed wireframe skeleton backdrop matching the missing entity */}
                <div className={`notFoundBackdropSkeleton variant-${type}`} aria-hidden="true">
                    {type === 'user' ? (
                        <>
                            <div className="skCover" />
                            <div className="skProfileHeader">
                                <div className="skAvatar" />
                                <div className="skIdentity">
                                    <div className="skLine w45" />
                                    <div className="skLine w28" />
                                    <div className="skLine w60" />
                                </div>
                            </div>
                            <div className="skTabs">
                                <div className="skPill" />
                                <div className="skPill" />
                                <div className="skPill" />
                            </div>
                            <div className="skBodyCard">
                                <div className="skLine w75" />
                                <div className="skLine w50" />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="skPostHeader">
                                <div className="skSmallAvatar" />
                                <div className="skIdentity">
                                    <div className="skLine w35" />
                                    <div className="skLine w20" />
                                </div>
                            </div>
                            <div className="skLine w90" />
                            <div className="skLine w65" />
                            <div className="skMediaBox" />
                            <div className="skActions">
                                <div className="skPill" />
                                <div className="skPill" />
                                <div className="skPill" />
                            </div>
                        </>
                    )}
                </div>

                {/* Foreground Glass Card */}
                <div className="notFoundCard">
                    <div className="notFoundIconBadge">
                        <i className={config.icon} aria-hidden="true" />
                    </div>
                    <span className="notFoundTag">{config.badge}</span>
                    <h2>{title || config.title}</h2>
                    <p>{description || config.description(targetLabel)}</p>

                    <div className="notFoundActions">
                        {showBackButton && (
                            <button type="button" className="nfBtn secondary" onClick={handleGoBack}>
                                <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                                <span>Quay lại</span>
                            </button>
                        )}
                        <button type="button" className="nfBtn primary" onClick={() => navigate('/')}>
                            <i className="fa-solid fa-house" aria-hidden="true" />
                            <span>Về trang chủ</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default NotFoundState;
