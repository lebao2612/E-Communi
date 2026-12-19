import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './profile.scss';
import { useProfileLogic } from '../../scripts/profile';
import Post from '../../components/Post/Post';
import RichText from '../../components/RichText/RichText';
import ReportModal from '../../components/ReportModal/ReportModal';
import NotFoundState from '../../components/NotFoundState/NotFoundState';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import VerifiedBadge from '../../components/VerifiedBadge/VerifiedBadge';
import { hasCustomCoverImage } from '../../utils/coverHelper';
import { SocialLinkItem } from '../../types/user';

const SOCIAL_PLATFORM_META: Record<string, { icon: string; label: string }> = {
    facebook: { icon: 'fa-brands fa-facebook', label: 'Facebook' },
    instagram: { icon: 'fa-brands fa-instagram', label: 'Instagram' },
    github: { icon: 'fa-brands fa-github', label: 'GitHub' },
    youtube: { icon: 'fa-brands fa-youtube', label: 'YouTube' },
    x: { icon: 'fa-brands fa-x-twitter', label: 'X / Twitter' },
    linkedin: { icon: 'fa-brands fa-linkedin', label: 'LinkedIn' },
    tiktok: { icon: 'fa-brands fa-tiktok', label: 'TikTok' },
    website: { icon: 'fa-solid fa-link', label: 'Website' },
};

const normalizeSocialLinks = (links?: Array<SocialLinkItem | string>): SocialLinkItem[] => {
    if (!Array.isArray(links)) return [];
    return links
        .map((item) => {
            if (typeof item === 'string' && /^https?:\/\//i.test(item.trim())) {
                return { platform: 'website', url: item.trim() };
            }
            if (item && typeof item === 'object' && typeof item.url === 'string' && /^https?:\/\//i.test(item.url.trim())) {
                return { platform: item.platform || 'website', url: item.url.trim() };
            }
            return null;
        })
        .filter((x): x is SocialLinkItem => Boolean(x));
};
import api from '../../api/axios';
import { useAuthStore } from '../../stores/authStore';
import { toast } from '../../stores/toastStore';
import { Post as PostType } from '../../types/post';
import { formatTimeAgo } from '../../utils/dateUtils';
import images from '../../assets/images';

type FollowModalTab = 'followers' | 'following';
type ProfileContentTab = 'posts' | 'replies' | 'media' | 'saved';

interface UserReplyItem {
    _id: string;
    content: string;
    createdAt: string;
    user?: { _id: string; username: string; fullname: string; avatar?: string };
    replyTo?: { _id: string; username: string; fullname: string } | null;
    postId?: {
        _id: string;
        content?: string;
        images?: string[];
        user?: { _id: string; username: string; fullname: string; avatar?: string };
    } | null;
}

const Profile = () => {

    const {
        username,
        userLogin,
        userParam,
        userPosts,
        isLoadingProfile,
        profileError,
        handleButtonMessage,
        handleAvatarUpload,
        handleCoverUpload,
        handleButtonChangeProfile,
        setUserParam,
        updateUserAvatar,
        updateUserCover,
        followers,
        following,
        handleFollow,
        handleUnfollow,
    } = useProfileLogic();

    const navigate = useNavigate();
    const setAuthUser = useAuthStore((state) => state.setUser);
    const [followModalTab, setFollowModalTab] = useState<FollowModalTab | null>(null);
    const [modalFollowBusy, setModalFollowBusy] = useState<Record<string, boolean>>({});
    const [activeTab, setActiveTab] = useState<ProfileContentTab>('posts');
    const [userReplies, setUserReplies] = useState<UserReplyItem[]>([]);
    const [isLoadingReplies, setIsLoadingReplies] = useState(false);
    const [savedPosts, setSavedPosts] = useState<PostType[]>([]);
    const [isLoadingSaved, setIsLoadingSaved] = useState(false);
    const [showSafetyMenu, setShowSafetyMenu] = useState(false);
    const [isSafetyBusy, setIsSafetyBusy] = useState(false);
    const [isReportModalOpen, setIsReportModalOpen] = useState(false);
    const [isUploadingCover, setIsUploadingCover] = useState(false);
    const safetyMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!showSafetyMenu) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (safetyMenuRef.current && !safetyMenuRef.current.contains(e.target as Node)) {
                setShowSafetyMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showSafetyMenu]);

    const isOwnProfile = Boolean(userLogin?._id && userParam?._id && userLogin._id === userParam._id);
    const isBlockedProfile = Boolean(
        userParam?._id &&
        (userLogin?.blockedUsers || []).some((id: any) => (typeof id === 'string' ? id : id?._id) === userParam._id)
    );
    const isMutedProfile = Boolean(
        userParam?._id &&
        (userLogin?.mutedUsers || []).some((id: any) => (typeof id === 'string' ? id : id?._id) === userParam._id)
    );

    const handleToggleBlockProfile = async () => {
        if (!userParam?._id || !userLogin || isSafetyBusy) return;
        setShowSafetyMenu(false);
        setIsSafetyBusy(true);
        try {
            const endpoint = isBlockedProfile
                ? `/api/users/unblock/${userParam._id}`
                : `/api/users/block/${userParam._id}`;
            const res = await api.post(endpoint);
            if (Array.isArray(res.data?.blockedUsers)) {
                setAuthUser({
                    ...userLogin,
                    blockedUsers: res.data.blockedUsers,
                    following: isBlockedProfile
                        ? userLogin.following
                        : (userLogin.following || []).filter(
                            (item: any) => (typeof item === 'string' ? item : item?._id) !== userParam._id
                        ),
                });
            }
            toast[isBlockedProfile ? 'success' : 'warning'](
                res.data?.message || (isBlockedProfile ? 'Đã bỏ chặn người dùng' : 'Đã chặn người dùng')
            );
        } catch (err: any) {
            toast.error(err?.response?.data?.error || 'Không thể cập nhật trạng thái chặn.');
        } finally {
            setIsSafetyBusy(false);
        }
    };

    const handleToggleMuteProfile = async () => {
        if (!userParam?._id || !userLogin || isSafetyBusy) return;
        setShowSafetyMenu(false);
        setIsSafetyBusy(true);
        try {
            const endpoint = isMutedProfile
                ? `/api/users/unmute/${userParam._id}`
                : `/api/users/mute/${userParam._id}`;
            const res = await api.post(endpoint);
            if (Array.isArray(res.data?.mutedUsers)) {
                setAuthUser({ ...userLogin, mutedUsers: res.data.mutedUsers });
            }
            toast.info(res.data?.message || (isMutedProfile ? 'Đã mở tiếng người dùng' : 'Đã tắt tiếng người dùng'));
        } catch (err: any) {
            toast.error(err?.response?.data?.error || 'Không thể cập nhật trạng thái tắt tiếng.');
        } finally {
            setIsSafetyBusy(false);
        }
    };

    const mediaPosts = useMemo(
        () =>
            userPosts.filter(
                (p) =>
                    (Array.isArray(p.images) && p.images.length > 0) ||
                    (Array.isArray(p.media) && p.media.length > 0)
            ),
        [userPosts]
    );

    // Reset tab when navigating to a different profile
    useEffect(() => {
        setActiveTab('posts');
        setUserReplies([]);
        setSavedPosts([]);
    }, [userParam?._id]);

    useEffect(() => {
        if (activeTab === 'saved' && !isOwnProfile) {
            setActiveTab('posts');
        }
    }, [activeTab, isOwnProfile]);

    useEffect(() => {
        if (activeTab !== 'replies' || !userParam?.username) return;
        let cancelled = false;
        setIsLoadingReplies(true);
        api.get(`/api/users/${encodeURIComponent(userParam.username)}/replies`)
            .then((res) => {
                if (!cancelled) {
                    setUserReplies(res.data?.data || []);
                }
            })
            .catch((err) => {
                console.error('Failed to load user replies:', err);
            })
            .finally(() => {
                if (!cancelled) setIsLoadingReplies(false);
            });
        return () => {
            cancelled = true;
        };
    }, [activeTab, userParam?.username]);

    useEffect(() => {
        if (activeTab !== 'saved' || !isOwnProfile) return;
        let cancelled = false;
        setIsLoadingSaved(true);
        api.get('/api/posts/saved')
            .then((res) => {
                if (!cancelled) {
                    setSavedPosts(res.data?.data || []);
                }
            })
            .catch((err) => {
                console.error('Failed to load saved posts:', err);
            })
            .finally(() => {
                if (!cancelled) setIsLoadingSaved(false);
            });
        return () => {
            cancelled = true;
        };
    }, [activeTab, isOwnProfile]);

    const myFollowingIds = useMemo(() => {
        const list = userLogin?.following || [];
        return new Set(
            list.map((item: any) => (typeof item === 'string' ? item : item?._id)).filter(Boolean)
        );
    }, [userLogin?.following]);

    useEffect(() => {
        if (!followModalTab) return;
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setFollowModalTab(null);
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [followModalTab]);

    const handleModalToggleFollow = async (targetUserId: string) => {
        if (!userLogin || targetUserId === userLogin._id || modalFollowBusy[targetUserId]) return;
        const currentlyFollowing = myFollowingIds.has(targetUserId);
        setModalFollowBusy((prev) => ({ ...prev, [targetUserId]: true }));

        try {
            if (currentlyFollowing) {
                await api.post(`/api/users/unfollow/${targetUserId}`);
                const nextFollowing = (userLogin.following || []).filter(
                    (item: any) => (typeof item === 'string' ? item : item?._id) !== targetUserId
                );
                setAuthUser({ ...userLogin, following: nextFollowing });
            } else {
                await api.post(`/api/users/follow/${targetUserId}`);
                const nextFollowing = [...(userLogin.following || []), targetUserId];
                setAuthUser({ ...userLogin, following: nextFollowing });
            }
        } catch (err) {
            console.error('Modal follow toggle failed:', err);
        } finally {
            setModalFollowBusy((prev) => ({ ...prev, [targetUserId]: false }));
        }
    };

    const modalUsersList = followModalTab === 'followers' ? followers : following;

    const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const imageUrl = await handleAvatarUpload(event);
        if (imageUrl) {
            await updateUserAvatar(imageUrl);
            setUserParam((prev: any) => prev ? { ...prev, avatar: imageUrl } : undefined);
        }
    };

    const handleCoverChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        if (isUploadingCover) return;
        setIsUploadingCover(true);
        try {
            const imageUrl = await handleCoverUpload(event);
            if (imageUrl) {
                await updateUserCover(imageUrl);
                setUserParam((prev: any) => prev ? { ...prev, coverImage: imageUrl } : undefined);
            }
        } finally {
            setIsUploadingCover(false);
        }
    };

    return (
        <div className='profilePage'>
            {isLoadingProfile && (
                <div style={{ width: 'min(920px, 92vw)', margin: '24px auto' }}>
                    <PostSkeleton count={2} />
                </div>
            )}

            {!isLoadingProfile && (profileError || !userParam) && (
                <NotFoundState
                    type='user'
                    targetLabel={username ? `@${username}` : undefined}
                    description={
                        profileError === 'error'
                            ? 'Không thể tải trang cá nhân lúc này. Vui lòng thử lại sau.'
                            : undefined
                    }
                />
            )}

            {!isLoadingProfile && userParam && (
                <div>
                    <div className='media-container'>
                        <div className='coverBannerWrap'>
                            {hasCustomCoverImage(userParam.coverImage) ? (
                                <img src={userParam.coverImage} alt='background' className='backgroundImg' />
                            ) : (
                                <div className='backgroundImg defaultCoverGradient' aria-label='Ảnh bìa mặc định' />
                            )}
                            {isOwnProfile && (
                                <>
                                    <input
                                        type="file"
                                        id="cover-upload"
                                        style={{ display: 'none' }}
                                        accept="image/*"
                                        onChange={handleCoverChange}
                                        disabled={isUploadingCover}
                                    />
                                    <label
                                        htmlFor="cover-upload"
                                        className={`coverUploadBtn ${isUploadingCover ? 'uploading' : ''}`}
                                        title="Thay đổi ảnh bìa"
                                    >
                                        <i className={`fa-solid ${isUploadingCover ? 'fa-spinner fa-spin' : 'fa-camera'}`}></i>
                                        <span>{isUploadingCover ? 'Đang tải...' : 'Đổi ảnh bìa'}</span>
                                    </label>
                                </>
                            )}
                        </div>
                        <div className='infoGroup'>
                            <div className='avaGroup'>
                                <div className='avaPr'>
                                    <img src={userParam.avatar} alt='avatar' className='avatarUser' />
                                    {userLogin?._id === userParam._id && (
                                        <>
                                            <input
                                                type="file"
                                                id="avatar-upload"
                                                style={{ display: 'none' }}
                                                accept="image/*"
                                                onChange={handleAvatarChange}
                                            />
                                            <label htmlFor="avatar-upload">
                                                <i className="fa-solid fa-camera" style={{ cursor: 'pointer' }}></i>
                                            </label>
                                        </>
                                    )}
                                    {/* <i className="fa-solid fa-camera"></i> */}
                                </div>
                                <div className='namePr'>
                                    <p className='name'>
                                        {userParam.fullname}
                                        <VerifiedBadge verified={userParam.isVerifiedBadge} size='lg' />
                                    </p>
                                    <p className='username'>@{userParam.username}</p>
                                    <div className='followInfo'>
                                        <p
                                            className='followers clickableStat'
                                            onClick={() => setFollowModalTab('followers')}
                                            title='Xem danh sách người theo dõi'
                                        >
                                            <span className='bold'>{followers.length}</span> followers
                                        </p>
                                        <p
                                            className='following clickableStat'
                                            onClick={() => setFollowModalTab('following')}
                                            title='Xem danh sách đang theo dõi'
                                        >
                                            <span className='bold'>{following.length}</span> following
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {userLogin?._id === userParam._id ?
                                (<div className='changeProfile'>
                                    <i className="fa-solid fa-pen"></i>
                                    <p className='' onClick={() => handleButtonChangeProfile()}>Chỉnh sửa profile</p>
                                </div>) :
                                (<div className='actionButtons'>
                                    <div className='messageFriend'>
                                        <i className="fa-solid fa-message"></i>
                                        <p
                                            className=''
                                            onClick={() => handleButtonMessage(userParam._id)}
                                        >
                                            Nhắn tin
                                        </p>
                                    </div>
                                    {followers.some(u => u._id === userLogin?._id) ? (
                                        <div className='unfollowBtn' onClick={handleUnfollow}>
                                            <i className="fa-solid fa-user-minus"></i>
                                            <p>Unfollow</p>
                                        </div>
                                    ) : (
                                        <div className='followBtn' onClick={handleFollow}>
                                            <i className="fa-solid fa-user-plus"></i>
                                            <p>Follow</p>
                                        </div>
                                    )}
                                    <div className='profileSafetyMenuWrap' ref={safetyMenuRef}>
                                        <button
                                            type='button'
                                            className='profileSafetyBtn'
                                            aria-label='Tùy chọn an toàn'
                                            onClick={() => setShowSafetyMenu((prev) => !prev)}
                                        >
                                            <i className='fa-solid fa-ellipsis'></i>
                                        </button>
                                        {showSafetyMenu && (
                                            <div className='profileSafetyDropdown'>
                                                <button
                                                    type='button'
                                                    disabled={isSafetyBusy}
                                                    onClick={() => void handleToggleMuteProfile()}
                                                >
                                                    <i className='fa-solid fa-volume-xmark'></i>
                                                    <span>{isMutedProfile ? 'Mở tiếng tài khoản' : 'Tắt tiếng tài khoản'}</span>
                                                </button>
                                                <button
                                                    type='button'
                                                    className='danger'
                                                    disabled={isSafetyBusy}
                                                    onClick={() => void handleToggleBlockProfile()}
                                                >
                                                    <i className='fa-solid fa-ban'></i>
                                                    <span>{isBlockedProfile ? 'Bỏ chặn người dùng' : 'Chặn người dùng'}</span>
                                                </button>
                                                <button
                                                    type='button'
                                                    className='danger'
                                                    onClick={() => {
                                                        setShowSafetyMenu(false);
                                                        setIsReportModalOpen(true);
                                                    }}
                                                >
                                                    <i className='fa-regular fa-flag'></i>
                                                    <span>Báo cáo tài khoản</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>)
                            }
                        </div>
                    </div>
                    <div className='listPost'>
                        <div className='friendInfo'>
                            <div className='generalInfo'>
                                <h3 className=''>Giới thiệu</h3>
                                <ul className='introGroup'>
                                    {userParam.bio && (
                                        <li>
                                            <i className="fa-solid fa-info"></i>
                                            <p>{userParam.bio}</p>
                                        </li>
                                    )}
                                    {normalizeSocialLinks(userParam.socialLinks).map((link, idx) => {
                                        const meta = SOCIAL_PLATFORM_META[link.platform] || SOCIAL_PLATFORM_META.website;
                                        const shortHost = link.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
                                        return (
                                            <li key={`${link.url}-${idx}`} className='socialLinkRow'>
                                                <i className={meta.icon} aria-hidden='true'></i>
                                                <a
                                                    href={link.url}
                                                    target='_blank'
                                                    rel='noopener noreferrer'
                                                    className='profileSocialAnchor'
                                                    title={link.url}
                                                >
                                                    {shortHost}
                                                </a>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>

                            <div className='generalInfo'>
                                <h3 className=''>Ảnh</h3>
                                <ul className='picGroup'>
                                    {
                                        userPosts.map((postPic) => (postPic.images && postPic.images.length > 0 &&
                                            <li
                                                className='eachPic'
                                                key={postPic._id}
                                                onClick={() => navigate(`/post/${postPic._id}`)}
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <img src={postPic.images[0]} className='picPost' alt='picImg' />
                                            </li>
                                        ))
                                    }
                                </ul>
                            </div>
                        </div>


                        <div className="newfeed">
                            <div className="profileTabsBar">
                                <button
                                    type="button"
                                    className={`profileTabBtn ${activeTab === 'posts' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('posts')}
                                >
                                    <i className="fa-regular fa-note-sticky"></i>
                                    <span>Bài viết</span>
                                    <span className="tabCount">{userPosts.length}</span>
                                </button>
                                <button
                                    type="button"
                                    className={`profileTabBtn ${activeTab === 'replies' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('replies')}
                                >
                                    <i className="fa-regular fa-comment-dots"></i>
                                    <span>Trả lời</span>
                                </button>
                                <button
                                    type="button"
                                    className={`profileTabBtn ${activeTab === 'media' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('media')}
                                >
                                    <i className="fa-regular fa-images"></i>
                                    <span>Ảnh/Media</span>
                                    <span className="tabCount">{mediaPosts.length}</span>
                                </button>
                                {isOwnProfile && (
                                    <button
                                        type="button"
                                        className={`profileTabBtn ${activeTab === 'saved' ? 'active' : ''}`}
                                        onClick={() => setActiveTab('saved')}
                                    >
                                        <i className="fa-regular fa-bookmark"></i>
                                        <span>Đã lưu</span>
                                    </button>
                                )}
                            </div>

                            {activeTab === 'posts' && (
                                userPosts.length === 0 ? (
                                    <div className='emptyPost'>
                                        <i className="iconEmpty fa-solid fa-circle-exclamation"></i>
                                        <p className='textEmpty'>Chưa có bài viết nào</p>
                                    </div>
                                ) : (
                                    [...userPosts]
                                        .sort((a, b) => {
                                            const aPinned = userParam.pinnedPost && String(a._id) === String(userParam.pinnedPost) ? 1 : 0;
                                            const bPinned = userParam.pinnedPost && String(b._id) === String(userParam.pinnedPost) ? 1 : 0;
                                            return bPinned - aPinned;
                                        })
                                        .map((post) => {
                                            const isPostPinned = Boolean(
                                                userParam.pinnedPost && String(post._id) === String(userParam.pinnedPost)
                                            );
                                            return (
                                                <Post
                                                    key={post._id}
                                                    post={post}
                                                    currentUserAvatar={userLogin?.avatar}
                                                    isPinned={isPostPinned}
                                                    onTogglePin={(postId, nowPinned) => {
                                                        setUserParam((prev: any) =>
                                                            prev ? { ...prev, pinnedPost: nowPinned ? postId : null } : prev
                                                        );
                                                    }}
                                                />
                                            );
                                        })
                                )
                            )}

                            {activeTab === 'replies' && (
                                isLoadingReplies ? (
                                    <div className='emptyPost'>
                                        <p className='textEmpty'>Đang tải bình luận...</p>
                                    </div>
                                ) : userReplies.length === 0 ? (
                                    <div className='emptyPost'>
                                        <i className="iconEmpty fa-regular fa-comment-dots"></i>
                                        <p className='textEmpty'>Chưa có bình luận trả lời nào</p>
                                    </div>
                                ) : (
                                    <div className='profileRepliesList'>
                                        {userReplies.map((reply) => (
                                            <div
                                                key={reply._id}
                                                className='profileReplyCard'
                                                onClick={() => reply.postId?._id && navigate(`/post/${reply.postId._id}`)}
                                            >
                                                <div className='replyCardHeader'>
                                                    <img
                                                        src={reply.user?.avatar || userParam.avatar}
                                                        alt={reply.user?.fullname || userParam.fullname}
                                                        className='replyCardAva'
                                                    />
                                                    <div className='replyCardMeta'>
                                                        <span className='replyCardName'>{reply.user?.fullname || userParam.fullname}</span>
                                                        <span className='replyCardTime'>{formatTimeAgo(reply.createdAt)}</span>
                                                    </div>
                                                </div>
                                                <p className='replyCardContext'>
                                                    <i className='fa-solid fa-reply'></i>
                                                    {reply.replyTo?.username
                                                        ? `Trả lời @${reply.replyTo.username}`
                                                        : reply.postId?.user?.username
                                                            ? `Bình luận bài viết của @${reply.postId.user.username}`
                                                            : 'Bình luận trên một bài viết'}
                                                </p>
                                                <p className='replyCardContent'>
                                                    <RichText text={reply.content} />
                                                </p>
                                                {reply.postId?.content && (
                                                    <div className='replyCardPostSnippet'>
                                                        “{reply.postId.content}”
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )
                            )}

                            {activeTab === 'media' && (
                                mediaPosts.length === 0 ? (
                                    <div className='emptyPost'>
                                        <i className="iconEmpty fa-regular fa-images"></i>
                                        <p className='textEmpty'>Chưa có bài viết hình ảnh nào</p>
                                    </div>
                                ) : (
                                    <div className='profileMediaGrid'>
                                        {mediaPosts.map((post) => {
                                            const firstVideo = (post.media || []).find((m) => m.type === 'video');
                                            const firstImg = post.images?.[0] || (post.media || []).find((m) => m.type === 'image')?.url;
                                            return (
                                                <div
                                                    key={post._id}
                                                    className='profileMediaTile'
                                                    onClick={() => navigate(`/post/${post._id}`)}
                                                >
                                                    {firstImg ? (
                                                        <img src={firstImg} alt='media' />
                                                    ) : firstVideo ? (
                                                        <video src={firstVideo.url} preload='metadata' muted />
                                                    ) : null}
                                                    {firstVideo && (
                                                        <span className='mediaCountBadge videoBadge'>
                                                            <i className='fa-solid fa-play'></i> Video
                                                        </span>
                                                    )}
                                                    {!firstVideo && post.images && post.images.length > 1 && (
                                                        <span className='mediaCountBadge'>
                                                            <i className='fa-regular fa-clone'></i> {post.images.length}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )
                            )}

                            {activeTab === 'saved' && isOwnProfile && (
                                isLoadingSaved ? (
                                    <div className='emptyPost'>
                                        <p className='textEmpty'>Đang tải bài viết đã lưu...</p>
                                    </div>
                                ) : savedPosts.length === 0 ? (
                                    <div className='emptyPost'>
                                        <i className="iconEmpty fa-regular fa-bookmark"></i>
                                        <p className='textEmpty'>Bạn chưa lưu bài viết nào</p>
                                    </div>
                                ) : (
                                    savedPosts.map((post) => (
                                        <Post
                                            key={post._id}
                                            post={post}
                                            currentUserAvatar={userLogin?.avatar}
                                            onUnbookmarked={(removedId) =>
                                                setSavedPosts((prev) => prev.filter((item) => item._id !== removedId))
                                            }
                                        />
                                    ))
                                )
                            )}
                        </div>
                    </div>
                </div>
            )}

            {followModalTab && (
                <div className='followModalOverlay' onClick={() => setFollowModalTab(null)}>
                    <div className='followModal' onClick={(e) => e.stopPropagation()}>
                        <div className='followModalHeader'>
                            <div className='followModalTabs'>
                                <button
                                    type='button'
                                    className={followModalTab === 'followers' ? 'active' : ''}
                                    onClick={() => setFollowModalTab('followers')}
                                >
                                    Followers ({followers.length})
                                </button>
                                <button
                                    type='button'
                                    className={followModalTab === 'following' ? 'active' : ''}
                                    onClick={() => setFollowModalTab('following')}
                                >
                                    Following ({following.length})
                                </button>
                            </div>
                            <button
                                type='button'
                                className='followModalClose'
                                onClick={() => setFollowModalTab(null)}
                                aria-label='Đóng'
                            >
                                ×
                            </button>
                        </div>

                        <div className='followModalBody'>
                            {modalUsersList.length === 0 ? (
                                <p className='followModalEmpty'>
                                    {followModalTab === 'followers'
                                        ? 'Chưa có người theo dõi nào.'
                                        : 'Chưa theo dõi tài khoản nào.'}
                                </p>
                            ) : (
                                modalUsersList.map((member: any) => {
                                    const isSelf = member._id === userLogin?._id;
                                    const isFollowingMember = myFollowingIds.has(member._id);
                                    const isBusy = Boolean(modalFollowBusy[member._id]);

                                    return (
                                        <div className='followModalUserRow' key={member._id}>
                                            <div
                                                className='memberIdentity'
                                                onClick={() => {
                                                    setFollowModalTab(null);
                                                    navigate(`/${member.username}`);
                                                }}
                                            >
                                                <img
                                                    src={member.avatar || images.avaFriend}
                                                    alt={member.fullname}
                                                    className='memberAva'
                                                />
                                                <div className='memberMeta'>
                                                    <p className='memberName'>{member.fullname}</p>
                                                    <p className='memberUsername'>@{member.username}</p>
                                                </div>
                                            </div>
                                            {!isSelf && userLogin && (
                                                <button
                                                    type='button'
                                                    className={`memberFollowBtn ${isFollowingMember ? 'following' : ''}`}
                                                    disabled={isBusy}
                                                    onClick={() => void handleModalToggleFollow(member._id)}
                                                >
                                                    {isFollowingMember ? 'Đang theo dõi' : 'Theo dõi'}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

            {userParam && (
                <ReportModal
                    isOpen={isReportModalOpen}
                    onClose={() => setIsReportModalOpen(false)}
                    targetType='user'
                    targetId={userParam._id}
                    targetLabel={`@${userParam.username}`}
                />
            )}

        </div>

    )
}


export default Profile;