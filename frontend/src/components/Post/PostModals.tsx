import React, { useRef } from 'react';
import { Post as PostType, ReplyPolicy } from '../../types/post';
import EmojiPickerButton from '../EmojiPicker/EmojiPickerButton';
import { insertEmojiAtCursor } from '../EmojiPicker/emojiUtils';
import CustomSelect from '../CustomSelect/CustomSelect';
import { MentionSuggestionsPopover } from '../MentionAutocomplete/MentionAutocomplete';
import { useMentionAutocomplete } from '../MentionAutocomplete/useMentionAutocomplete';
import { POST_PRIVACY_OPTIONS, POST_REPLY_OPTIONS } from './postConstants';

interface EditPostModalProps {
  isOpen: boolean;
  editContent: string;
  editPrivacy: string;
  editReplyPolicy: ReplyPolicy;
  editError: string | null;
  isSaving: boolean;
  onChangeContent: (val: string) => void;
  onChangePrivacy: (val: string) => void;
  onChangeReplyPolicy: (val: ReplyPolicy) => void;
  onClose: () => void;
  onSave: () => Promise<void>;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  isOpen,
  editContent,
  editPrivacy,
  editReplyPolicy,
  editError,
  isSaving,
  onChangeContent,
  onChangePrivacy,
  onChangeReplyPolicy,
  onClose,
  onSave,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mention = useMentionAutocomplete({
    value: editContent,
    onChange: onChangeContent,
    inputRef: textareaRef,
  });

  if (!isOpen) return null;

  return (
    <div className="postActionModalOverlay" onClick={onClose}>
      <div className="postActionModal" onClick={(e) => e.stopPropagation()}>
        <div className="postActionModalHeader">
          <h3>Chỉnh sửa bài viết</h3>
          <button type="button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="postActionModalBody">
          <div className="mentionInputAnchor">
            <textarea
              ref={textareaRef}
              className="editPostTextarea"
              rows={4}
              value={editContent}
              onChange={(e) => {
                onChangeContent(e.target.value);
                mention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) =>
                mention.syncMentionFromCursor(editContent, e.currentTarget.selectionStart)
              }
              onKeyUp={(e) => {
                if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                mention.syncMentionFromCursor(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart
                );
              }}
              onKeyDown={(e) => {
                mention.handleKeyDown(e);
              }}
              onBlur={() => setTimeout(mention.closeMention, 120)}
              placeholder="Nội dung bài viết..."
            />
            <MentionSuggestionsPopover
              isOpen={mention.isOpen}
              query={mention.query}
              suggestions={mention.suggestions}
              isLoading={mention.isLoading}
              highlightedIndex={mention.highlightedIndex}
              onHoverIndex={mention.setHighlightedIndex}
              onSelect={mention.selectMentionUser}
              placement="bottom"
            />
          </div>
          <div className="editPostToolbar">
            <EmojiPickerButton
              placement="top-left"
              ariaLabel="Chèn emoji khi sửa bài"
              onSelect={(emoji) =>
                insertEmojiAtCursor(textareaRef.current, editContent, emoji, onChangeContent)
              }
            />
            <div className="editPolicySelectors">
              <CustomSelect
                value={
                  (editPrivacy === 'followers' ? 'followers' : 'public') as 'public' | 'followers'
                }
                options={POST_PRIVACY_OPTIONS}
                onChange={(val) => onChangePrivacy(val)}
                menuTitle="Ai có thể xem bài viết?"
                placement="top-right"
                compact
              />
              <CustomSelect
                value={editReplyPolicy}
                options={POST_REPLY_OPTIONS}
                onChange={onChangeReplyPolicy}
                menuTitle="Ai có thể bình luận?"
                placement="top-right"
                compact
              />
            </div>
          </div>
          {editError && <p className="editPostError">{editError}</p>}
        </div>
        <div className="postActionModalFooter">
          <button type="button" className="modalCancelBtn" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="modalPrimaryBtn"
            disabled={isSaving}
            onClick={() => void onSave()}
          >
            {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface QuotePostModalProps {
  isOpen: boolean;
  repostTarget: PostType;
  quoteInput: string;
  quotePrivacy: 'public' | 'followers';
  quoteError: string | null;
  isSubmitting: boolean;
  onChangeQuote: (val: string) => void;
  onChangePrivacy: (val: 'public' | 'followers') => void;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}

export const QuotePostModal: React.FC<QuotePostModalProps> = ({
  isOpen,
  repostTarget,
  quoteInput,
  quotePrivacy,
  quoteError,
  isSubmitting,
  onChangeQuote,
  onChangePrivacy,
  onClose,
  onSubmit,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mention = useMentionAutocomplete({
    value: quoteInput,
    onChange: onChangeQuote,
    inputRef: textareaRef,
  });

  if (!isOpen) return null;

  return (
    <div className="postActionModalOverlay" onClick={onClose}>
      <div className="postActionModal quotePostModal" onClick={(e) => e.stopPropagation()}>
        <div className="postActionModalHeader">
          <h3>Trích dẫn bài viết</h3>
          <button type="button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="postActionModalBody">
          <div className="mentionInputAnchor">
            <textarea
              ref={textareaRef}
              className="editPostTextarea"
              rows={3}
              value={quoteInput}
              onChange={(e) => {
                onChangeQuote(e.target.value);
                mention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) =>
                mention.syncMentionFromCursor(quoteInput, e.currentTarget.selectionStart)
              }
              onKeyUp={(e) => {
                if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                mention.syncMentionFromCursor(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart
                );
              }}
              onKeyDown={(e) => {
                mention.handleKeyDown(e);
              }}
              onBlur={() => setTimeout(mention.closeMention, 120)}
              placeholder="Viết suy nghĩ của bạn... (Hỗ trợ #hashtag và @mention)"
              autoFocus
            />
            <MentionSuggestionsPopover
              isOpen={mention.isOpen}
              query={mention.query}
              suggestions={mention.suggestions}
              isLoading={mention.isLoading}
              highlightedIndex={mention.highlightedIndex}
              onHoverIndex={mention.setHighlightedIndex}
              onSelect={mention.selectMentionUser}
              placement="bottom"
            />
          </div>
          <div className="editPostToolbar">
            <EmojiPickerButton
              placement="top-left"
              ariaLabel="Chèn emoji khi trích dẫn"
              onSelect={(emoji) =>
                insertEmojiAtCursor(textareaRef.current, quoteInput, emoji, onChangeQuote)
              }
            />
            <CustomSelect
              value={quotePrivacy}
              options={POST_PRIVACY_OPTIONS}
              onChange={onChangePrivacy}
              menuTitle="Ai có thể xem bài viết?"
              placement="bottom-right"
              compact
            />
          </div>
          <div className="quotePreviewBox">
            <div className="quotePreviewAuthor">
              <img src={repostTarget.user?.avatar} alt="" />
              <strong>{repostTarget.user?.fullname}</strong>
              <span>@{repostTarget.user?.username}</span>
            </div>
            <p className="quotePreviewText">
              {repostTarget.quoteText || repostTarget.content || '(Bài viết có hình ảnh)'}
            </p>
          </div>
          {quoteError && <p className="editPostError">{quoteError}</p>}
        </div>
        <div className="postActionModalFooter">
          <button type="button" className="modalCancelBtn" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="modalPrimaryBtn"
            disabled={isSubmitting || !quoteInput.trim()}
            onClick={() => void onSubmit()}
          >
            {isSubmitting ? 'Đang đăng...' : 'Đăng trích dẫn'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeletePostModalProps {
  isOpen: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const DeletePostModal: React.FC<DeletePostModalProps> = ({
  isOpen,
  isDeleting,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="postActionModalOverlay" onClick={onClose}>
      <div className="postActionModal confirmDeleteModal" onClick={(e) => e.stopPropagation()}>
        <div className="postActionModalHeader">
          <h3>Xóa bài viết?</h3>
          <button type="button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="postActionModalBody">
          <p className="confirmDeleteText">
            Hành động này không thể hoàn tác. Toàn bộ bình luận thuộc bài viết này cũng sẽ bị xóa.
          </p>
        </div>
        <div className="postActionModalFooter">
          <button type="button" className="modalCancelBtn" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="modalDangerBtn"
            disabled={isDeleting}
            onClick={() => void onConfirm()}
          >
            {isDeleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </div>
    </div>
  );
};
