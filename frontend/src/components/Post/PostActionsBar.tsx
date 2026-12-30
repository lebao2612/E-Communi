import React, { RefObject } from 'react';
import { Post as PostType } from '../../types/post';

interface PostActionsBarProps {
  isLiked: boolean;
  likesCount: number;
  commentsCount: number;
  isReposted: boolean;
  repostCount: number;
  showRepostMenu: boolean;
  isOriginalOwner: boolean;
  isRepostBusy: boolean;
  isPureRepost: boolean;
  populatedOriginal: PostType | null;
  copiedLink: boolean;
  isBookmarked: boolean;
  repostMenuRef: RefObject<HTMLDivElement | null>;
  onLike: () => Promise<void>;
  onToggleComments: () => Promise<void>;
  onToggleRepostMenu: () => void;
  onToggleRepost: () => Promise<void>;
  onOpenQuoteModal: () => void;
  onCopyLink: () => Promise<void>;
  onToggleBookmark: () => Promise<void>;
}

const PostActionsBar: React.FC<PostActionsBarProps> = ({
  isLiked,
  likesCount,
  commentsCount,
  isReposted,
  repostCount,
  showRepostMenu,
  isOriginalOwner,
  isRepostBusy,
  isPureRepost,
  populatedOriginal,
  copiedLink,
  isBookmarked,
  repostMenuRef,
  onLike,
  onToggleComments,
  onToggleRepostMenu,
  onToggleRepost,
  onOpenQuoteModal,
  onCopyLink,
  onToggleBookmark,
}) => {
  return (
    <div className="interactPost">
      <div className="interact-action" onClick={() => void onLike()}>
        <i
          className={
            isLiked ? 'fa-heart love_icon fa-solid is_loved' : 'fa-heart love_icon fa-regular'
          }
        ></i>
        <span className="interact-count">{likesCount}</span>
      </div>
      <div className="interact-action" onClick={() => void onToggleComments()}>
        <i className="fa-regular fa-comment comment_icon"></i>
        <span className="interact-count">{commentsCount}</span>
      </div>
      <div className="repostActionWrapper" ref={repostMenuRef}>
        <div
          className={`interact-action repost-action ${isReposted ? 'reposted' : ''}`}
          onClick={onToggleRepostMenu}
          title="Đăng lại hoặc trích dẫn bài viết"
        >
          <i className="fa-solid fa-retweet repost_icon"></i>
          <span className="interact-count">{repostCount}</span>
        </div>
        {showRepostMenu && (
          <div className="repostDropdown">
            {!isOriginalOwner && (
              <button
                type="button"
                disabled={isRepostBusy || (isPureRepost && !populatedOriginal)}
                onClick={() => void onToggleRepost()}
              >
                <i className="fa-solid fa-retweet"></i>
                <span>{isReposted ? 'Hủy đăng lại' : 'Đăng lại ngay'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isPureRepost && !populatedOriginal}
              onClick={onOpenQuoteModal}
            >
              <i className="fa-solid fa-quote-left"></i>
              <span>{isOriginalOwner ? 'Trích dẫn bài viết này' : 'Trích dẫn (Quote)'}</span>
            </button>
          </div>
        )}
      </div>
      <div
        className={`interact-action share-action ${copiedLink ? 'copied' : ''}`}
        onClick={() => void onCopyLink()}
        title="Sao chép liên kết bài viết"
      >
        <i className={`fa-solid ${copiedLink ? 'fa-check' : 'fa-share-nodes'} share_icon`}></i>
        <span className="interact-count">{copiedLink ? 'Đã sao chép!' : 'Chia sẻ'}</span>
      </div>
      <div
        className={`interact-action bookmark-action ${isBookmarked ? 'bookmarked' : ''}`}
        onClick={() => void onToggleBookmark()}
        title={isBookmarked ? 'Bỏ lưu bài viết' : 'Lưu bài viết'}
      >
        <i
          className={`${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark bookmark_icon`}
        ></i>
      </div>
    </div>
  );
};

export default PostActionsBar;
