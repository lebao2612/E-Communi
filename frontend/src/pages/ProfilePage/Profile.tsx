import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './profile.scss';
import { useProfileLogic } from '../../scripts/profile';
import ReportModal from '../../components/ReportModal/ReportModal';
import NotFoundState from '../../components/NotFoundState/NotFoundState';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import { extractEntityId, getApiErrorMessage, IdRef } from '../../components/Post/postConstants';
import api from '../../api/axios';
import { useAuthStore } from '../../stores/authStore';
import { toast } from '../../stores/toastStore';
import { Post as PostType } from '../../types/post';
import ProfileHeader from './components/ProfileHeader';
import ProfileContentTabs from './components/ProfileContentTabs';
import FollowListModal from './components/FollowListModal';
import {
  FollowModalTab,
  normalizeSocialLinks,
  ProfileContentTab,
  SOCIAL_PLATFORM_META,
  UserReplyItem,
} from './components/profileMeta';

const Profile = () => {
  const {
    username,
    userLogin,
    userParam,
    userPosts,
    setUserPosts,
    isPrivateRestricted,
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
  const [prevProfileId, setPrevProfileId] = useState(userParam?._id);
  const [userReplies, setUserReplies] = useState<UserReplyItem[]>([]);
  const [loadedRepliesFor, setLoadedRepliesFor] = useState<string | null>(null);
  const [savedPosts, setSavedPosts] = useState<PostType[]>([]);
  const [loadedSavedFor, setLoadedSavedFor] = useState<string | null>(null);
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
    (userLogin?.blockedUsers || []).some((id) => extractEntityId(id as IdRef) === userParam._id)
  );
  const isMutedProfile = Boolean(
    userParam?._id &&
    (userLogin?.mutedUsers || []).some((id) => extractEntityId(id as IdRef) === userParam._id)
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
                (item) => extractEntityId(item as IdRef) !== userParam._id
              ),
        });
      }
      toast[isBlockedProfile ? 'success' : 'warning'](
        res.data?.message || (isBlockedProfile ? 'Đã bỏ chặn người dùng' : 'Đã chặn người dùng')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật trạng thái chặn.'));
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
      toast.info(
        res.data?.message || (isMutedProfile ? 'Đã mở tiếng người dùng' : 'Đã tắt tiếng người dùng')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật trạng thái tắt tiếng.'));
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

  if (userParam?._id !== prevProfileId) {
    setPrevProfileId(userParam?._id);
    setActiveTab('posts');
    setUserReplies([]);
    setSavedPosts([]);
    setLoadedRepliesFor(null);
    setLoadedSavedFor(null);
  }

  const effectiveTab: ProfileContentTab =
    (activeTab === 'saved' || activeTab === 'drafts') && !isOwnProfile ? 'posts' : activeTab;

  const isLoadingReplies =
    effectiveTab === 'replies' &&
    Boolean(userParam?.username) &&
    loadedRepliesFor !== userParam?.username;

  const isLoadingSaved =
    effectiveTab === 'saved' && isOwnProfile && loadedSavedFor !== (userParam?._id || null);

  useEffect(() => {
    if (effectiveTab !== 'replies' || !userParam?.username) return;
    let cancelled = false;
    const targetUsername = userParam.username;
    api
      .get(`/api/users/${encodeURIComponent(targetUsername)}/replies`)
      .then((res) => {
        if (!cancelled) setUserReplies(res.data?.data || []);
      })
      .catch((err) => console.error('Failed to load user replies:', err))
      .finally(() => {
        if (!cancelled) setLoadedRepliesFor(targetUsername);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveTab, userParam?.username]);

  useEffect(() => {
    if (effectiveTab !== 'saved' || !isOwnProfile || !userParam?._id) return;
    let cancelled = false;
    const ownerId = userParam._id;
    api
      .get('/api/posts/saved')
      .then((res) => {
        if (!cancelled) setSavedPosts(res.data?.data || []);
      })
      .catch((err) => console.error('Failed to load saved posts:', err))
      .finally(() => {
        if (!cancelled) setLoadedSavedFor(ownerId);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveTab, isOwnProfile, userParam?._id]);

  const myFollowingIds = useMemo(() => {
    const list = userLogin?.following || [];
    return new Set(list.map((item) => extractEntityId(item as IdRef)).filter(Boolean));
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
          (item) => extractEntityId(item as IdRef) !== targetUserId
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

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const imageUrl = await handleAvatarUpload(event);
    if (imageUrl) {
      await updateUserAvatar(imageUrl);
      setUserParam((prev) => (prev ? { ...prev, avatar: imageUrl } : undefined));
    }
  };

  const handleCoverChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (isUploadingCover) return;
    setIsUploadingCover(true);
    try {
      const imageUrl = await handleCoverUpload(event);
      if (imageUrl) {
        await updateUserCover(imageUrl);
        setUserParam((prev) => (prev ? { ...prev, coverImage: imageUrl } : undefined));
      }
    } finally {
      setIsUploadingCover(false);
    }
  };

  return (
    <div className="profilePage">
      {isLoadingProfile && (
        <div style={{ width: 'min(920px, 92vw)', margin: '24px auto' }}>
          <PostSkeleton count={2} />
        </div>
      )}

      {!isLoadingProfile && (profileError || !userParam) && (
        <NotFoundState
          type="user"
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
          <ProfileHeader
            userParam={userParam}
            userLogin={userLogin}
            isOwnProfile={isOwnProfile}
            followers={followers}
            following={following}
            isUploadingCover={isUploadingCover}
            showSafetyMenu={showSafetyMenu}
            isSafetyBusy={isSafetyBusy}
            isMutedProfile={isMutedProfile}
            isBlockedProfile={isBlockedProfile}
            safetyMenuRef={safetyMenuRef}
            onAvatarChange={handleAvatarChange}
            onCoverChange={handleCoverChange}
            onOpenFollowModal={setFollowModalTab}
            onEditProfile={handleButtonChangeProfile}
            onMessageUser={handleButtonMessage}
            onFollow={handleFollow}
            onUnfollow={handleUnfollow}
            onToggleSafetyMenu={() => setShowSafetyMenu((prev) => !prev)}
            onToggleMute={handleToggleMuteProfile}
            onToggleBlock={handleToggleBlockProfile}
            onOpenReport={() => {
              setShowSafetyMenu(false);
              setIsReportModalOpen(true);
            }}
          />

          <div className="listPost">
            <div className="friendInfo">
              <div className="generalInfo">
                <h3>Giới thiệu</h3>
                <ul className="introGroup">
                  {userParam.bio && (
                    <li>
                      <i className="fa-solid fa-info"></i>
                      <p>{userParam.bio}</p>
                    </li>
                  )}
                  {normalizeSocialLinks(userParam.socialLinks).map((link, idx) => {
                    const meta =
                      SOCIAL_PLATFORM_META[link.platform] || SOCIAL_PLATFORM_META.website;
                    const shortHost = link.url
                      .replace(/^https?:\/\/(www\.)?/i, '')
                      .replace(/\/$/, '');
                    return (
                      <li key={`${link.url}-${idx}`} className="socialLinkRow">
                        <i className={meta.icon} aria-hidden="true"></i>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="profileSocialAnchor"
                          title={link.url}
                        >
                          {shortHost}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {userPosts.some((p) => p.images && p.images.length > 0) && (
                <div className="generalInfo">
                  <h3>Ảnh</h3>
                  <ul className="picGroup">
                    {userPosts
                      .filter((postPic) => postPic.images && postPic.images.length > 0)
                      .slice(0, 6)
                      .map((postPic) => (
                        <li
                          className="eachPic"
                          key={postPic._id}
                          onClick={() => navigate(`/post/${postPic._id}`)}
                          style={{ cursor: 'pointer' }}
                        >
                          <img
                            src={postPic.images![0]}
                            className="picPost"
                            alt="picImg"
                            loading="lazy"
                            decoding="async"
                          />
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>

            <ProfileContentTabs
              activeTab={effectiveTab}
              onChangeTab={setActiveTab}
              isOwnProfile={isOwnProfile}
              isPrivateRestricted={isPrivateRestricted}
              userParam={userParam}
              userLoginAvatar={userLogin?.avatar}
              userPosts={userPosts}
              mediaPosts={mediaPosts}
              userReplies={userReplies}
              isLoadingReplies={isLoadingReplies}
              savedPosts={savedPosts}
              isLoadingSaved={isLoadingSaved}
              onTogglePin={(postId, nowPinned) => {
                setUserParam((prev) =>
                  prev ? { ...prev, pinnedPost: nowPinned ? postId : null } : prev
                );
              }}
              onUnbookmarked={(removedId) =>
                setSavedPosts((prev) => prev.filter((item) => item._id !== removedId))
              }
              onDraftPublished={(publishedPost) => setUserPosts((prev) => [publishedPost, ...prev])}
            />
          </div>
        </div>
      )}

      <FollowListModal
        activeTab={followModalTab}
        followers={followers}
        following={following}
        userLoginId={userLogin?._id}
        myFollowingIds={myFollowingIds}
        busyMap={modalFollowBusy}
        onChangeTab={setFollowModalTab}
        onClose={() => setFollowModalTab(null)}
        onToggleFollow={handleModalToggleFollow}
      />

      {userParam && (
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          targetType="user"
          targetId={userParam._id}
          targetLabel={`@${userParam.username}`}
        />
      )}
    </div>
  );
};

export default Profile;
