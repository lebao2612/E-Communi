import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./home.scss";
import images from "../../assets/images/index";
import api from "../../api/axios";
import { useHomeLogic } from '../../scripts/home';
import CreatePostModal from '../../components/CreatePostModal/CreatePostModal';
import Post from '../../components/Post/Post';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import VerifiedBadge from '../../components/VerifiedBadge/VerifiedBadge';
import StoriesBar from '../../components/Stories/StoriesBar';
import { usePresenceStore } from '../../stores/presenceStore';
import { useAuthStore } from '../../stores/authStore';
import { useMessageStore } from '../../stores/messageStore';
import { extractEntityId, IdRef } from '../../utils/errorUtils';


const Home = () => {

    const {
        allUsers,
        allPosts,
        feedType,
        setFeedType,
        sortType,
        setSortType,
        hasMore,
        refreshFeed,
        user,
        handleProfileButtonClick,
        isModalOpen,
        setIsModalOpen,
        handlePostCreated,
        lastPostElementRef,
        isLoadingPosts
    } = useHomeLogic();

    const onlineUserIds = usePresenceStore((state) => state.onlineUserIds);
    const setAuthUser = useAuthStore((state) => state.setUser);
    const conversations = useMessageStore((state) => state.conversations);
    const setConversations = useMessageStore((state) => state.setConversations);
    const navigate = useNavigate();
    const [followBusyIds, setFollowBusyIds] = useState<Record<string, boolean>>({});
    const [trendingTags, setTrendingTags] = useState<Array<{ tag: string; count: number }>>([]);
    const [smartSuggestions, setSmartSuggestions] = useState<Array<{
        _id: string;
        username: string;
        fullname: string;
        avatar?: string;
        isVerifiedBadge?: boolean;
        mutualCount?: number;
    }>>([]);

    useEffect(() => {
        if (!user?._id) return;
        let cancelled = false;
        api.get('/api/users/suggestions', { params: { limit: 5 } })
            .then((res) => {
                if (!cancelled && Array.isArray(res.data?.users)) {
                    setSmartSuggestions(res.data.users);
                }
            })
            .catch(() => {
                // Fallback cleanly to allUsers
            });
        return () => {
            cancelled = true;
        };
    }, [user?._id]);

    useEffect(() => {
        let cancelled = false;
        api.get('/api/posts/trending-tags')
            .then((res) => {
                if (!cancelled && Array.isArray(res.data?.data)) {
                    setTrendingTags(res.data.data);
                }
            })
            .catch((err) => {
                console.error('Failed to fetch trending tags:', err);
            });
        return () => {
            cancelled = true;
        };
    }, [allPosts.length]);

    useEffect(() => {
        if (!user?._id) return;
        let cancelled = false;
        api.get('/api/conversations')
            .then((res) => {
                if (!cancelled && Array.isArray(res.data?.data)) {
                    setConversations(res.data.data);
                }
            })
            .catch(() => {
                // Keep existing store conversations on transient error
            });
        return () => {
            cancelled = true;
        };
    }, [user?._id, setConversations]);

    const followingIdSet = useMemo(() => {
        const list = user?.following || [];
        return new Set(
            list.map((item) => extractEntityId(item as IdRef)).filter(Boolean)
        );
    }, [user?.following]);

    const followerIdSet = useMemo(() => {
        const list = user?.followers || [];
        return new Set(
            list.map((item) => extractEntityId(item as IdRef)).filter(Boolean)
        );
    }, [user?.followers]);

    const mutualFriends = useMemo(() => {
        if (!user) return [];
        return allUsers
            .filter(
                (u) =>
                    u._id !== user._id &&
                    followingIdSet.has(u._id) &&
                    followerIdSet.has(u._id)
            )
            .sort((a, b) => Number(onlineUserIds.has(b._id)) - Number(onlineUserIds.has(a._id)));
    }, [allUsers, user, followingIdSet, followerIdSet, onlineUserIds]);

    const groupConversations = useMemo(
        () => conversations.filter((conv) => conv.type === 'group'),
        [conversations]
    );

    const suggestedUsers = useMemo(() => {
        if (!user) return [];
        if (smartSuggestions.length > 0) {
            return smartSuggestions.slice(0, 4);
        }
        const notFollowing = allUsers.filter((u) => u._id !== user._id && !followingIdSet.has(u._id));
        const base = notFollowing.length > 0 ? notFollowing : allUsers.filter((u) => u._id !== user._id);
        return base.slice(0, 4).map((u) => ({ ...u, mutualCount: 0 }));
    }, [smartSuggestions, allUsers, user, followingIdSet]);

    const handleQuickToggleFollow = async (targetUserId: string) => {
        if (!user || followBusyIds[targetUserId]) return;
        const currentlyFollowing = followingIdSet.has(targetUserId);
        setFollowBusyIds((prev) => ({ ...prev, [targetUserId]: true }));

        try {
            if (currentlyFollowing) {
                await api.post(`/api/users/unfollow/${targetUserId}`);
                const nextFollowing = (user.following || []).filter(
                    (item) => extractEntityId(item as IdRef) !== targetUserId
                );
                setAuthUser({ ...user, following: nextFollowing });
            } else {
                await api.post(`/api/users/follow/${targetUserId}`);
                const nextFollowing = [...(user.following || []), targetUserId];
                setAuthUser({ ...user, following: nextFollowing });
            }
        } catch (err) {
            console.error('Quick follow toggle failed:', err);
        } finally {
            setFollowBusyIds((prev) => ({ ...prev, [targetUserId]: false }));
        }
    };

    return (
        <div className="home">
            {user && (
                <div className="home-container">
                    <div className="main-content">
                        <div className="profile-container">
                            <div className="profile-header">
                                <img src={user.coverImage} alt="Background" className="bg-image" />
                                <div className="profile-info">
                                    <div className="avatar-container">
                                        <div className="follow-container">
                                            <p className="number">{user.followers?.length || 0}</p>
                                            <p className="text">Followers</p>
                                        </div>
                                        <img src={user.avatar} alt="Avatar" className="avatar-image" />
                                        <div className="follow-container">
                                            <p className="number">{user.following?.length || 0}</p>
                                            <p className="text">Following</p>
                                        </div>
                                    </div>

                                    <div className="more-info">
                                        <h3 className="profile-name">{user.fullname}</h3>
                                        <h3 className="profile-tag">{user.username}</h3>
                                        <p className="profile-description">
                                            {user.bio}
                                        </p>
                                        <button
                                            className="follow-button"
                                            onClick={handleProfileButtonClick}
                                        >
                                            My Profile
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="features">
                                <h2 className="head">Gợi ý theo dõi</h2>
                                {suggestedUsers.length === 0 ? (
                                    <p className="emptySuggestions">Bạn đã theo dõi tất cả thành viên!</p>
                                ) : (
                                    <ul className="suggestedList">
                                        {suggestedUsers.map((candidate) => {
                                            const isFollowing = followingIdSet.has(candidate._id);
                                            const isBusy = Boolean(followBusyIds[candidate._id]);
                                            return (
                                                <li className="suggestedItem" key={candidate._id}>
                                                    <div
                                                        className="suggestedIdentity"
                                                        onClick={() => navigate(`/${candidate.username}`)}
                                                    >
                                                        <img
                                                            src={candidate.avatar || images.avaFriend}
                                                            alt={candidate.fullname}
                                                            className="suggestedAva"
                                                        />
                                                        <div className="suggestedMeta">
                                                            <p className="suggestedName">
                                                                {candidate.fullname}
                                                                <VerifiedBadge verified={candidate.isVerifiedBadge} size="sm" />
                                                            </p>
                                                            <p className="suggestedHandle">
                                                                {candidate.mutualCount && candidate.mutualCount > 0
                                                                    ? `Có ${candidate.mutualCount} người theo dõi chung`
                                                                    : `@${candidate.username}`}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className={`quickFollowBtn ${isFollowing ? 'following' : ''}`}
                                                        disabled={isBusy}
                                                        onClick={() => void handleQuickToggleFollow(candidate._id)}
                                                    >
                                                        {isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>

                            <div className="features">
                                <h2 className="head">Chủ đề nổi bật</h2>
                                {trendingTags.length === 0 ? (
                                    <p className="emptySuggestions">
                                        Chưa có hashtag nào. Hãy thử thêm <strong>#ECommunity</strong> vào bài viết!
                                    </p>
                                ) : (
                                    <ul className="trendingTagsList">
                                        {trendingTags.slice(0, 8).map((item) => (
                                            <li
                                                key={item.tag}
                                                className="trendingTagItem"
                                                onClick={() => navigate(`/hashtag/${encodeURIComponent(item.tag)}`)}
                                            >
                                                <span className="trendingTagName">#{item.tag}</span>
                                                <span className="trendingTagCount">{item.count} bài viết</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>

                            <div className="features">
                                <h2 className="head">Lối tắt nhanh</h2>
                                <ul className="quickLinksList">
                                    <li className="quickLinkItem" onClick={() => navigate('/changeprofile')}>
                                        <i className="fa-solid fa-user-pen"></i>
                                        <span>Chỉnh sửa hồ sơ</span>
                                    </li>
                                    <li className="quickLinkItem" onClick={() => navigate('/message')}>
                                        <i className="fa-solid fa-comments"></i>
                                        <span>Tin nhắn & Cuộc gọi</span>
                                    </li>
                                    <li className="quickLinkItem" onClick={() => navigate('/setting')}>
                                        <i className="fa-solid fa-gear"></i>
                                        <span>Cài đặt & Bảo mật</span>
                                    </li>
                                </ul>
                            </div>
                        </div>

                        <div className="content-container">
                            <StoriesBar />
                            <div className="statusPost">
                                <img src={user.avatar} alt="avatar" className="imgPost" />
                                <input
                                    type="text"
                                    placeholder={`Bạn đang nghĩ gì, ${user.fullname}?`}
                                    className="inputPost"
                                    readOnly={true}
                                    onClick={() => setIsModalOpen(true)}
                                    onChange={() => { }}
                                />
                                <i className="fa-solid fa-image sendIcon" onClick={() => setIsModalOpen(true)} />
                            </div>

                            <CreatePostModal
                                isOpen={isModalOpen}
                                onClose={() => setIsModalOpen(false)}
                                user={user}
                                onPostCreated={handlePostCreated}
                            />

                            <div className="feedTabsBar">
                                <div className="feedTabs">
                                    <button
                                        type="button"
                                        className={`feedTabBtn ${feedType === 'all' ? 'active' : ''}`}
                                        onClick={() => void setFeedType('all')}
                                    >
                                        <i className="fa-solid fa-compass"></i>
                                        <span>Khám phá</span>
                                    </button>
                                    <button
                                        type="button"
                                        className={`feedTabBtn ${feedType === 'following' ? 'active' : ''}`}
                                        onClick={() => void setFeedType('following')}
                                    >
                                        <i className="fa-solid fa-user-group"></i>
                                        <span>Đang theo dõi</span>
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    className="feedRefreshBtn"
                                    onClick={() => void refreshFeed()}
                                    disabled={isLoadingPosts}
                                    title="Làm mới bảng tin"
                                    aria-label="Làm mới bảng tin"
                                >
                                    <i className={`fa-solid fa-rotate-right ${isLoadingPosts ? 'fa-spin' : ''}`}></i>
                                </button>
                            </div>

                            {feedType === 'all' && (
                                <div className="feedSortBar">
                                    <span className="sortLabel">Sắp xếp:</span>
                                    <div className="sortPills">
                                        <button
                                            type="button"
                                            className={`sortPillBtn ${sortType === 'latest' ? 'active' : ''}`}
                                            onClick={() => void setSortType('latest')}
                                        >
                                            <i className="fa-regular fa-clock"></i>
                                            <span>Mới nhất</span>
                                        </button>
                                        <button
                                            type="button"
                                            className={`sortPillBtn ${sortType === 'trending' ? 'active' : ''}`}
                                            onClick={() => void setSortType('trending')}
                                        >
                                            <i className="fa-solid fa-fire"></i>
                                            <span>Nổi bật</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="newfeed">
                                {
                                    allPosts.map((post, index) => {
                                        const isLast = allPosts.length === index + 1;
                                        return (
                                            <Post
                                                key={post._id}
                                                post={post}
                                                currentUserAvatar={user?.avatar}
                                                lastPostElementRef={isLast ? lastPostElementRef : undefined}
                                            />
                                        )
                                    })
                                }
                                {!isLoadingPosts && allPosts.length === 0 && (
                                    <div className="feedEmptyState">
                                        <i className="fa-regular fa-newspaper"></i>
                                        <h4>
                                            {feedType === 'following'
                                                ? 'Chưa có bài viết từ người bạn đang theo dõi'
                                                : 'Chưa có bài viết nào'}
                                        </h4>
                                        <p>
                                            {feedType === 'following'
                                                ? 'Hãy theo dõi thêm bạn bè hoặc chuyển sang tab Khám phá để xem các bài viết mới nhất.'
                                                : 'Hãy là người đầu tiên chia sẻ khoảnh khắc hôm nay!'}
                                        </p>
                                        {feedType === 'following' && (
                                            <button
                                                type="button"
                                                className="exploreSwitchBtn"
                                                onClick={() => void setFeedType('all')}
                                            >
                                                Chuyển sang Khám phá
                                            </button>
                                        )}
                                    </div>
                                )}
                                {isLoadingPosts && <PostSkeleton count={allPosts.length === 0 ? 3 : 1} />}
                                {!isLoadingPosts && !hasMore && allPosts.length > 0 && (
                                    <div className="feedStatusText">Bạn đã xem hết bài viết ✨</div>
                                )}

                            </div>
                        </div>

                        <div className="friends-container">
                            <p className="contact-head">Liên hệ</p>

                            <p className="contactSectionLabel">
                                Bạn bè ({mutualFriends.length})
                            </p>
                            {mutualFriends.length === 0 ? (
                                <p className="contactEmptyText">
                                    Chưa có bạn bè theo dõi hai chiều. Hãy theo dõi nhau để nhắn tin nhanh tại đây.
                                </p>
                            ) : (
                                <div className="friendList">
                                    {mutualFriends.map((friend) => (
                                        <div
                                            key={friend._id}
                                            className="eachFriend"
                                            onClick={() => navigate(`/message/${friend._id}`)}
                                            title={`Nhắn tin với ${friend.fullname}`}
                                        >
                                            <div className="ava-wrapper">
                                                <img
                                                    src={friend.avatar || images.friend1}
                                                    alt={friend.fullname}
                                                    className="ava_eachFriend"
                                                />
                                                <span
                                                    className={`online-indicator ${onlineUserIds.has(friend._id) ? 'online' : 'offline'}`}
                                                ></span>
                                            </div>
                                            <div className="contactMeta">
                                                <p className="name_eachFriend">
                                                    {friend.fullname}
                                                    <VerifiedBadge verified={friend.isVerifiedBadge} size="sm" />
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <p className="contactSectionLabel contactSectionLabel--groups">
                                Nhóm trò chuyện ({groupConversations.length})
                            </p>
                            {groupConversations.length === 0 ? (
                                <p className="contactEmptyText">
                                    Chưa tham gia nhóm nào. Tạo nhóm mới trong mục Tin nhắn!
                                </p>
                            ) : (
                                <div className="friendList">
                                    {groupConversations.map((group) => (
                                        <div
                                            key={group._id}
                                            className="eachFriend"
                                            onClick={() =>
                                                navigate(`/message?group=${encodeURIComponent(group._id)}`)
                                            }
                                            title={`Mở nhóm ${group.name}`}
                                        >
                                            <div className="ava-wrapper">
                                                {group.avatar ? (
                                                    <img
                                                        src={group.avatar}
                                                        alt={group.name}
                                                        className="ava_eachFriend"
                                                    />
                                                ) : (
                                                    <div className="groupAvaFallback">
                                                        <i className="fa-solid fa-users" />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="contactMeta">
                                                <p className="name_eachFriend">{group.name}</p>
                                                <span className="contactSub">
                                                    {group.participants?.length || 0} thành viên
                                                </span>
                                            </div>
                                            {group.unreadCount > 0 && (
                                                <span className="contactUnreadBadge">
                                                    {group.unreadCount > 99 ? '99+' : group.unreadCount}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            )}

        </div>
    );
}

export default Home;