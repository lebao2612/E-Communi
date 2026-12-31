import React from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../../types/user';
import { Post as PostType } from '../../../types/post';
import Post from '../../../components/Post/Post';
import RichText from '../../../components/RichText/RichText';
import { formatTimeAgo } from '../../../utils/dateUtils';
import { ProfileContentTab, UserReplyItem } from './profileMeta';
import ProfileDraftsPanel from './ProfileDraftsPanel';

interface ProfileContentTabsProps {
  activeTab: ProfileContentTab;
  onChangeTab: (tab: ProfileContentTab) => void;
  isOwnProfile: boolean;
  isPrivateRestricted?: boolean;
  userParam: User;
  userLoginAvatar?: string;
  userPosts: PostType[];
  mediaPosts: PostType[];
  userReplies: UserReplyItem[];
  isLoadingReplies: boolean;
  savedPosts: PostType[];
  isLoadingSaved: boolean;
  onTogglePin: (postId: string, nowPinned: boolean) => void;
  onUnbookmarked: (removedId: string) => void;
  onDraftPublished?: (publishedPost: PostType) => void;
}

const ProfileContentTabs: React.FC<ProfileContentTabsProps> = ({
  activeTab,
  onChangeTab,
  isOwnProfile,
  isPrivateRestricted = false,
  userParam,
  userLoginAvatar,
  userPosts,
  mediaPosts,
  userReplies,
  isLoadingReplies,
  savedPosts,
  isLoadingSaved,
  onTogglePin,
  onUnbookmarked,
  onDraftPublished,
}) => {
  const navigate = useNavigate();

  return (
    <div className="newfeed">
      <div className="profileTabsBar">
        <button
          type="button"
          className={`profileTabBtn ${activeTab === 'posts' ? 'active' : ''}`}
          onClick={() => onChangeTab('posts')}
        >
          <i className="fa-regular fa-note-sticky"></i>
          <span>Bài viết</span>
          <span className="tabCount">{userPosts.length}</span>
        </button>
        <button
          type="button"
          className={`profileTabBtn ${activeTab === 'replies' ? 'active' : ''}`}
          onClick={() => onChangeTab('replies')}
        >
          <i className="fa-regular fa-comment-dots"></i>
          <span>Trả lời</span>
        </button>
        <button
          type="button"
          className={`profileTabBtn ${activeTab === 'media' ? 'active' : ''}`}
          onClick={() => onChangeTab('media')}
        >
          <i className="fa-regular fa-images"></i>
          <span>Ảnh/Media</span>
          <span className="tabCount">{mediaPosts.length}</span>
        </button>
        {isOwnProfile && (
          <>
            <button
              type="button"
              className={`profileTabBtn ${activeTab === 'saved' ? 'active' : ''}`}
              onClick={() => onChangeTab('saved')}
            >
              <i className="fa-regular fa-bookmark"></i>
              <span>Đã lưu</span>
            </button>
            <button
              type="button"
              className={`profileTabBtn ${activeTab === 'drafts' ? 'active' : ''}`}
              onClick={() => onChangeTab('drafts')}
            >
              <i className="fa-regular fa-file-lines"></i>
              <span>Nháp</span>
            </button>
          </>
        )}
      </div>

      {activeTab === 'posts' &&
        (isPrivateRestricted ? (
          <div className="emptyPost">
            <i className="iconEmpty fa-solid fa-lock"></i>
            <p className="textEmpty">
              Tài khoản này ở chế độ riêng tư. Hãy theo dõi để xem bài viết.
            </p>
          </div>
        ) : userPosts.length === 0 ? (
          <div className="emptyPost">
            <i className="iconEmpty fa-solid fa-circle-exclamation"></i>
            <p className="textEmpty">Chưa có bài viết nào</p>
          </div>
        ) : (
          [...userPosts]
            .sort((a, b) => {
              const aPinned =
                userParam.pinnedPost && String(a._id) === String(userParam.pinnedPost) ? 1 : 0;
              const bPinned =
                userParam.pinnedPost && String(b._id) === String(userParam.pinnedPost) ? 1 : 0;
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
                  currentUserAvatar={userLoginAvatar}
                  isPinned={isPostPinned}
                  onTogglePin={onTogglePin}
                />
              );
            })
        ))}

      {activeTab === 'replies' &&
        (isLoadingReplies ? (
          <div className="emptyPost">
            <p className="textEmpty">Đang tải bình luận...</p>
          </div>
        ) : userReplies.length === 0 ? (
          <div className="emptyPost">
            <i className="iconEmpty fa-regular fa-comment-dots"></i>
            <p className="textEmpty">Chưa có bình luận trả lời nào</p>
          </div>
        ) : (
          <div className="profileRepliesList">
            {userReplies.map((reply) => (
              <div
                key={reply._id}
                className="profileReplyCard"
                onClick={() => reply.postId?._id && navigate(`/post/${reply.postId._id}`)}
              >
                <div className="replyCardHeader">
                  <img
                    src={reply.user?.avatar || userParam.avatar}
                    alt={reply.user?.fullname || userParam.fullname}
                    loading="lazy"
                    decoding="async"
                    className="replyCardAva"
                  />
                  <div className="replyCardMeta">
                    <span className="replyCardName">
                      {reply.user?.fullname || userParam.fullname}
                    </span>
                    <span className="replyCardTime">{formatTimeAgo(reply.createdAt)}</span>
                  </div>
                </div>
                <p className="replyCardContext">
                  <i className="fa-solid fa-reply"></i>
                  {reply.replyTo?.username
                    ? `Trả lời @${reply.replyTo.username}`
                    : reply.postId?.user?.username
                      ? `Bình luận bài viết của @${reply.postId.user.username}`
                      : 'Bình luận trên một bài viết'}
                </p>
                <p className="replyCardContent">
                  <RichText text={reply.content} />
                </p>
                {reply.postId?.content && (
                  <div className="replyCardPostSnippet">“{reply.postId.content}”</div>
                )}
              </div>
            ))}
          </div>
        ))}

      {activeTab === 'media' &&
        (mediaPosts.length === 0 ? (
          <div className="emptyPost">
            <i className="iconEmpty fa-regular fa-images"></i>
            <p className="textEmpty">Chưa có bài viết hình ảnh nào</p>
          </div>
        ) : (
          <div className="profileMediaGrid">
            {mediaPosts.map((post) => {
              const firstVideo = (post.media || []).find((m) => m.type === 'video');
              const firstImg =
                post.images?.[0] || (post.media || []).find((m) => m.type === 'image')?.url;
              return (
                <div
                  key={post._id}
                  className="profileMediaTile"
                  onClick={() => navigate(`/post/${post._id}`)}
                >
                  {firstImg ? (
                    <img src={firstImg} alt="media" loading="lazy" decoding="async" />
                  ) : firstVideo ? (
                    <video src={firstVideo.url} preload="metadata" muted />
                  ) : null}
                  {firstVideo && (
                    <span className="mediaCountBadge videoBadge">
                      <i className="fa-solid fa-play"></i> Video
                    </span>
                  )}
                  {!firstVideo && post.images && post.images.length > 1 && (
                    <span className="mediaCountBadge">
                      <i className="fa-regular fa-clone"></i> {post.images.length}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {activeTab === 'saved' &&
        isOwnProfile &&
        (isLoadingSaved ? (
          <div className="emptyPost">
            <p className="textEmpty">Đang tải bài viết đã lưu...</p>
          </div>
        ) : savedPosts.length === 0 ? (
          <div className="emptyPost">
            <i className="iconEmpty fa-regular fa-bookmark"></i>
            <p className="textEmpty">Bạn chưa lưu bài viết nào</p>
          </div>
        ) : (
          savedPosts.map((post) => (
            <Post
              key={post._id}
              post={post}
              currentUserAvatar={userLoginAvatar}
              onUnbookmarked={onUnbookmarked}
            />
          ))
        ))}

      {activeTab === 'drafts' && isOwnProfile && (
        <ProfileDraftsPanel
          ownerId={userParam._id}
          onDraftPublished={(publishedPost) => {
            if (onDraftPublished) {
              onDraftPublished(publishedPost);
            }
          }}
        />
      )}
    </div>
  );
};

export default ProfileContentTabs;
