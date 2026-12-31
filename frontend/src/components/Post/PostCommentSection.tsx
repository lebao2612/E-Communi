import React, { useRef } from 'react';
import { Post as PostType, ReplyPolicy } from '../../types/post';
import { User } from '../../types/user';
import { Comment } from '../../types/comment';
import EmojiPickerButton from '../EmojiPicker/EmojiPickerButton';
import { insertEmojiAtCursor } from '../EmojiPicker/emojiUtils';
import { MentionSuggestionsPopover } from '../MentionAutocomplete/MentionAutocomplete';
import { useMentionAutocomplete } from '../MentionAutocomplete/useMentionAutocomplete';
import CommentThread from './CommentThread';

interface PostCommentSectionProps {
  post: PostType;
  user: User | null | undefined;
  currentUserAvatar?: string;
  showComments: boolean;
  isLoadingComments: boolean;
  comments: Comment[];
  replyingTo: Comment | null;
  canComment: boolean;
  displayReplyPolicy: ReplyPolicy;
  commentInput: string;
  onChangeCommentInput: (val: string) => void;
  onSubmitComment: () => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onToggleLikeComment: (commentId: string) => Promise<void>;
  onAddReply: (parentComment: Comment, content: string) => Promise<void>;
  onReplyClick: (comment: Comment) => void;
  onCancelReply: () => void;
}

const PostCommentSection: React.FC<PostCommentSectionProps> = ({
  post,
  user,
  currentUserAvatar,
  showComments,
  isLoadingComments,
  comments,
  replyingTo,
  canComment,
  displayReplyPolicy,
  commentInput,
  onChangeCommentInput,
  onSubmitComment,
  onDeleteComment,
  onToggleLikeComment,
  onAddReply,
  onReplyClick,
  onCancelReply,
}) => {
  const commentInputRef = useRef<HTMLInputElement>(null);
  const commentMention = useMentionAutocomplete({
    value: commentInput,
    onChange: onChangeCommentInput,
    inputRef: commentInputRef,
  });

  return (
    <>
      {showComments && (
        <div className="commentsSection">
          {isLoadingComments ? (
            <p className="loadingComments">Đang tải bình luận...</p>
          ) : (
            <CommentThread
              comments={comments}
              post={post}
              currentUser={user}
              currentUserAvatar={currentUserAvatar}
              onDeleteComment={onDeleteComment}
              onToggleLikeComment={onToggleLikeComment}
              onAddReply={onAddReply}
              onReplyClick={onReplyClick}
              replyingTo={replyingTo}
              onCancelReply={onCancelReply}
              canComment={canComment}
            />
          )}
        </div>
      )}

      {canComment ? (
        <div className="writeComment">
          <img src={currentUserAvatar} alt="avatar" className="avaUser" />
          <div className="mentionInputAnchor">
            <input
              ref={commentInputRef}
              type="text"
              placeholder="Viết bình luận... (Hỗ trợ @nhắc đến)"
              className="inputComment"
              value={commentInput}
              onChange={(e) => {
                onChangeCommentInput(e.target.value);
                commentMention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) =>
                commentMention.syncMentionFromCursor(commentInput, e.currentTarget.selectionStart)
              }
              onKeyUp={(e) => {
                if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                commentMention.syncMentionFromCursor(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart
                );
              }}
              onKeyDown={(e) => {
                if (commentMention.handleKeyDown(e)) return;
                if (e.key === 'Enter') void onSubmitComment();
              }}
              onBlur={() => setTimeout(commentMention.closeMention, 120)}
            />
            <MentionSuggestionsPopover
              isOpen={commentMention.isOpen}
              query={commentMention.query}
              suggestions={commentMention.suggestions}
              isLoading={commentMention.isLoading}
              highlightedIndex={commentMention.highlightedIndex}
              onHoverIndex={commentMention.setHighlightedIndex}
              onSelect={commentMention.selectMentionUser}
              placement="top"
            />
          </div>
          <EmojiPickerButton
            placement="top-right"
            ariaLabel="Chèn emoji vào bình luận"
            onSelect={(emoji) =>
              insertEmojiAtCursor(
                commentInputRef.current,
                commentInput,
                emoji,
                onChangeCommentInput
              )
            }
          />
          <i
            className="fa-regular fa-paper-plane sendButton"
            onClick={() => void onSubmitComment()}
          ></i>
        </div>
      ) : (
        <div className="replyRestrictedNotice">
          <i
            className={`fa-solid ${
              displayReplyPolicy === 'nobody' ? 'fa-comment-slash' : 'fa-user-lock'
            }`}
          ></i>
          <span>
            {displayReplyPolicy === 'nobody'
              ? 'Tác giả đã tắt bình luận cho bài viết này.'
              : `Chỉ người theo dõi @${post.user?.username || 'tác giả'} mới có thể bình luận.`}
          </span>
        </div>
      )}
    </>
  );
};

export default PostCommentSection;
