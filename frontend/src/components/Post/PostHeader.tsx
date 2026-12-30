import React, { RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Post as PostType, ReplyPolicy } from '../../types/post';
import { User } from '../../types/user';
import { formatTimeAgo } from '../../utils/dateUtils';
import VerifiedBadge from '../VerifiedBadge/VerifiedBadge';

interface PostHeaderProps {
  post: PostType;
  user: User | null | undefined;
  isPinned: boolean;
  isPureRepost: boolean;
  isPostOwner: boolean;
  displayPrivacy: string;
  displayReplyPolicy: ReplyPolicy;
  showOwnerMenu: boolean;
  isSafetyBusy: boolean;
  ownerMenuRef: RefObject<HTMLDivElement | null>;
  onToggleOwnerMenu: () => void;
  onOpenPostDetail: () => void;
  onOpenEditModal: () => void;
  onPinPost: () => Promise<void>;
  onOpenDeleteModal: () => void;
  onMuteAuthor: () => Promise<void>;
  onBlockAuthor: () => Promise<void>;
  onOpenReportModal: () => void;
}

const PostHeader: React.FC<PostHeaderProps> = ({
  post,
  user,
  isPinned,
  isPureRepost,
  isPostOwner,
  displayPrivacy,
  displayReplyPolicy,
  showOwnerMenu,
  isSafetyBusy,
  ownerMenuRef,
  onToggleOwnerMenu,
  onOpenPostDetail,
  onOpenEditModal,
  onPinPost,
  onOpenDeleteModal,
  onMuteAuthor,
  onBlockAuthor,
  onOpenReportModal,
}) => {
  const navigate = useNavigate();

  return (
    <>
      {isPinned && (
        <div className="pinnedPostBanner">
          <i className="fa-solid fa-thumbtack"></i>
          <span>Bài viết đã ghim</span>
        </div>
      )}
      {isPureRepost && (
        <div className="repostBanner">
          <i className="fa-solid fa-retweet"></i>
          <span onClick={() => post.user?.username && navigate(`/${post.user.username}`)}>
            <strong>{post.user?.fullname}</strong> đã đăng lại
          </span>
        </div>
      )}

      <div className="ownerPost">
        <img
          src={post.user?.avatar}
          alt="ownerAva"
          className="ownerAva"
          onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
          style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
        />
        <div className="ownerInfo">
          <p
            className="ownerTag"
            onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
            style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
          >
            @{post.user?.username}
          </p>
          <div className="ownerMeta">
            <p
              className="ownerName"
              onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
              style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
            >
              {post.user?.fullname}
              <VerifiedBadge verified={post.user?.isVerifiedBadge} size="sm" />
            </p>
            <span
              className="postDate clickableDate"
              onClick={onOpenPostDetail}
              title="Xem chi tiết bài viết"
            >
              {post.createdAt ? formatTimeAgo(post.createdAt) : ''}
            </span>
            <span className="privacyIcon">
              {displayPrivacy === 'public' ? (
                <i className="fa-solid fa-globe" title="Public"></i>
              ) : (
                <i className="fa-solid fa-users" title="Followers"></i>
              )}
            </span>
            {displayReplyPolicy !== 'everyone' && (
              <span
                className="replyPolicyBadge"
                title={
                  displayReplyPolicy === 'nobody'
                    ? 'Tác giả đã tắt bình luận'
                    : 'Chỉ người theo dõi mới có thể bình luận'
                }
              >
                <i
                  className={`fa-solid ${
                    displayReplyPolicy === 'nobody' ? 'fa-comment-slash' : 'fa-user-check'
                  }`}
                ></i>
              </span>
            )}
          </div>
        </div>

        {user && (
          <div className="postOwnerActions" ref={ownerMenuRef}>
            <button
              type="button"
              className="postMenuTrigger"
              aria-label="Tùy chọn bài viết"
              onClick={onToggleOwnerMenu}
            >
              <i className="fa-solid fa-ellipsis"></i>
            </button>
            {showOwnerMenu && (
              <div className="postOwnerDropdown">
                {isPostOwner ? (
                  <>
                    {!isPureRepost && (
                      <button type="button" onClick={onOpenEditModal}>
                        <i className="fa-regular fa-pen-to-square"></i>
                        <span>Chỉnh sửa bài viết</span>
                      </button>
                    )}
                    <button type="button" onClick={() => void onPinPost()}>
                      <i className="fa-solid fa-thumbtack"></i>
                      <span>
                        {isPinned || user?.pinnedPost === post._id
                          ? 'Bỏ ghim bài viết'
                          : 'Ghim lên trang cá nhân'}
                      </span>
                    </button>
                    <button type="button" className="dangerAction" onClick={onOpenDeleteModal}>
                      <i className="fa-regular fa-trash-can"></i>
                      <span>{isPureRepost ? 'Xóa bài đăng lại' : 'Xóa bài viết'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    {post.user?._id && (
                      <>
                        <button
                          type="button"
                          disabled={isSafetyBusy}
                          onClick={() => void onMuteAuthor()}
                        >
                          <i className="fa-solid fa-volume-xmark"></i>
                          <span>Tắt tiếng @{post.user.username}</span>
                        </button>
                        <button
                          type="button"
                          className="dangerAction"
                          disabled={isSafetyBusy}
                          onClick={() => void onBlockAuthor()}
                        >
                          <i className="fa-solid fa-ban"></i>
                          <span>Chặn @{post.user.username}</span>
                        </button>
                      </>
                    )}
                    <button type="button" className="dangerAction" onClick={onOpenReportModal}>
                      <i className="fa-regular fa-flag"></i>
                      <span>Báo cáo bài viết</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

export default PostHeader;
