import React, { useState, useRef } from 'react';
import { Post as PostType } from '../../types/post';
import { User } from '../../types/user';
import { Comment } from '../../types/comment';
import { formatTimeAgo } from '../../utils/dateUtils';
import EmojiPickerButton from '../EmojiPicker/EmojiPickerButton';
import { insertEmojiAtCursor } from '../EmojiPicker/emojiUtils';
import RichText from '../RichText/RichText';
import { MAX_REPLY_DEPTH } from './postConstants';

interface ReplyInputProps {
  parentComment: Comment;
  currentUserAvatar?: string;
  onSubmit: (parentComment: Comment, content: string) => Promise<void>;
  onCancel: () => void;
}

const ReplyInput: React.FC<ReplyInputProps> = ({
  parentComment,
  currentUserAvatar,
  onSubmit,
  onCancel,
}) => {
  const [replyContent, setReplyContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async () => {
    if (!replyContent.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmit(parentComment, replyContent);
      setReplyContent('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="reply-input-container">
      <img src={currentUserAvatar} alt="avatar" className="avaUser" />
      <div className="reply-input-wrapper">
        <input
          ref={replyInputRef}
          type="text"
          placeholder={'Reply to @' + (parentComment.user?.username || '') + '...'}
          className="inputComment reply-input"
          value={replyContent}
          onChange={(e) => setReplyContent(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          autoFocus
        />
        <div className="reply-input-actions">
          <EmojiPickerButton
            placement="top-right"
            ariaLabel="Chèn emoji vào câu trả lời"
            onSelect={(emoji) =>
              insertEmojiAtCursor(replyInputRef.current, replyContent, emoji, setReplyContent)
            }
          />
          <button type="button" className="cancel-btn" onClick={onCancel}>
            Hủy
          </button>
          <button
            type="button"
            className="sendButton reply-submit-btn"
            onClick={() => void handleSubmit()}
            disabled={!replyContent.trim() || isSubmitting}
          >
            {isSubmitting ? 'Đang gửi...' : 'Gửi'}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface CommentThreadProps {
  comments: Comment[];
  post: PostType;
  currentUser: User | null | undefined;
  currentUserAvatar?: string;
  onDeleteComment: (commentId: string) => Promise<void>;
  onToggleLikeComment: (commentId: string) => Promise<void>;
  onAddReply: (parentComment: Comment, content: string) => Promise<void>;
  onReplyClick: (comment: Comment) => void;
  replyingTo: Comment | null | undefined;
  onCancelReply: () => void;
  canComment?: boolean;
  depth?: number;
}

const CommentThread: React.FC<CommentThreadProps> = ({
  comments,
  post,
  currentUser,
  currentUserAvatar,
  onDeleteComment,
  onToggleLikeComment,
  onAddReply,
  onReplyClick,
  replyingTo,
  onCancelReply,
  canComment = true,
  depth = 0,
}) => {
  if (depth >= MAX_REPLY_DEPTH) return null;

  return (
    <div className={depth > 0 ? 'comment-thread nested-thread' : 'comment-thread'}>
      {comments.map((comment) => {
        const commentLikes = comment.likes || [];
        const isCommentLiked = Boolean(currentUser?._id && commentLikes.includes(currentUser._id));
        const isCommentAuthor = comment.user?._id === currentUser?._id;
        const isPostOwner = post.user?._id === currentUser?._id;

        return (
          <div key={comment._id} className={depth > 0 ? 'commentItem nested' : 'commentItem'}>
            <img src={comment.user?.avatar} alt="ava" className="commentAva" />
            <div className="commentBodyColumn">
              <div className="commentBubble">
                <div className="commentHeader">
                  <p className="commentAuthor">{comment.user?.fullname}</p>
                  {comment.replyTo && (
                    <span className="reply-to-label">
                      <i className="fa-solid fa-reply"></i>@{comment.replyTo.username}
                    </span>
                  )}
                  <span className="commentTime">{formatTimeAgo(comment.createdAt)}</span>
                </div>
                <p className="commentContent">
                  <RichText text={comment.content} />
                </p>
                <div className="commentActions">
                  <button
                    type="button"
                    className={`comment-like-btn ${isCommentLiked ? 'liked' : ''}`}
                    onClick={() => void onToggleLikeComment(comment._id)}
                  >
                    <i className={`${isCommentLiked ? 'fa-solid' : 'fa-regular'} fa-heart`}></i>
                    <span>{commentLikes.length > 0 ? commentLikes.length : 'Thích'}</span>
                  </button>
                  {canComment && depth < MAX_REPLY_DEPTH - 1 && (
                    <button
                      type="button"
                      className="reply-btn"
                      onClick={() => onReplyClick(comment)}
                    >
                      <i className="fa-solid fa-reply"></i>
                      <span>Trả lời</span>
                    </button>
                  )}
                  {(isCommentAuthor || isPostOwner) && (
                    <div className="commentOptions">
                      <i className="fa-solid fa-ellipsis optionIcon"></i>
                      <div className="optionsMenu">
                        <button type="button" onClick={() => void onDeleteComment(comment._id)}>
                          Xóa
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {replyingTo?._id === comment._id && (
                <ReplyInput
                  parentComment={comment}
                  currentUserAvatar={currentUserAvatar}
                  onSubmit={onAddReply}
                  onCancel={onCancelReply}
                />
              )}

              {comment.replies && comment.replies.length > 0 && (
                <CommentThread
                  comments={comment.replies}
                  post={post}
                  currentUser={currentUser}
                  currentUserAvatar={currentUserAvatar}
                  onDeleteComment={onDeleteComment}
                  onToggleLikeComment={onToggleLikeComment}
                  onAddReply={onAddReply}
                  onReplyClick={onReplyClick}
                  replyingTo={replyingTo}
                  onCancelReply={onCancelReply}
                  canComment={canComment}
                  depth={depth + 1}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default CommentThread;
