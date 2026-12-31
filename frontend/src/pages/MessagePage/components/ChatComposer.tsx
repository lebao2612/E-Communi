import React, { RefObject } from 'react';
import EmojiPickerButton from '../../../components/EmojiPicker/EmojiPickerButton';
import { insertEmojiAtCursor } from '../../../components/EmojiPicker/emojiUtils';
import LinkPreviewCard from '../../../components/LinkPreview/LinkPreviewCard';
import { Message as MessageItem, MessageLinkPreview } from '../../../types/message';
import { PendingChatFile } from '../../../scripts/message/usePendingChatFiles';
import { summarizeMessageText } from './messageHelpers';

interface ChatComposerProps {
  currentUserId?: string;
  partnerFullname: string;
  inputText: string;
  uploadError: string | null;
  pendingFiles: PendingChatFile[];
  isUploadingFiles: boolean;
  replyingToMessage: MessageItem | null;
  editingMessage?: MessageItem | null;
  linkPreview?: MessageLinkPreview | null;
  isRecordingVoice: boolean;
  recordingSeconds: number;
  chatInputRef: RefObject<HTMLInputElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onInputChange: (val: string) => void;
  onSendMessage: () => Promise<void>;
  onFileSelect: (files: FileList | null) => void;
  onRemovePendingFile: (index: number) => void;
  onCancelReply: () => void;
  onCancelEdit?: () => void;
  onSubmitEdit?: (content: string) => Promise<void>;
  onDismissLinkPreview?: () => void;
  onStartVoice: () => Promise<void>;
  onCancelVoice: () => void;
  onSendVoice: () => Promise<void>;
}

const ChatComposer: React.FC<ChatComposerProps> = ({
  currentUserId,
  partnerFullname,
  inputText,
  uploadError,
  pendingFiles,
  isUploadingFiles,
  replyingToMessage,
  editingMessage = null,
  linkPreview = null,
  isRecordingVoice,
  recordingSeconds,
  chatInputRef,
  fileInputRef,
  onInputChange,
  onSendMessage,
  onFileSelect,
  onRemovePendingFile,
  onCancelReply,
  onCancelEdit,
  onSubmitEdit,
  onDismissLinkPreview,
  onStartVoice,
  onCancelVoice,
  onSendVoice,
}) => {
  const handlePrimarySubmit = () => {
    if (editingMessage && onSubmitEdit) {
      void onSubmitEdit(inputText);
      return;
    }
    void onSendMessage();
  };
  return (
    <>
      {uploadError && (
        <div className="chatUploadError">
          <i className="fa-solid fa-circle-exclamation"></i>
          <span>{uploadError}</span>
        </div>
      )}

      {pendingFiles.length > 0 && (
        <div className="pendingAttachmentsBar">
          {pendingFiles.map((item, idx) => (
            <div className="pendingItem" key={`${item.file.name}-${idx}`}>
              {item.isImage && item.previewUrl ? (
                <img src={item.previewUrl} alt={item.file.name} className="pendingThumb" />
              ) : item.isVideo && item.previewUrl ? (
                <div className="pendingVideoThumbWrapper">
                  <video src={item.previewUrl} className="pendingThumb" muted />
                  <i className="fa-solid fa-play videoPlayBadge"></i>
                </div>
              ) : (
                <div className="pendingFileChip">
                  <i className="fa-solid fa-file-lines"></i>
                  <span className="pendingFileName">{item.file.name}</span>
                </div>
              )}
              <button
                type="button"
                className="removePendingBtn"
                onClick={() => onRemovePendingFile(idx)}
                aria-label="Xóa tệp"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {editingMessage && (
        <div className="replyComposerBar editingComposerBar">
          <div className="replyComposerContent">
            <span className="replyComposerTitle">
              <i className="fa-solid fa-pen" aria-hidden="true" /> Đang chỉnh sửa tin nhắn
            </span>
            <span className="replyComposerSnippet">{summarizeMessageText(editingMessage)}</span>
          </div>
          <button
            type="button"
            className="replyComposerClose"
            aria-label="Hủy chỉnh sửa"
            onClick={onCancelEdit}
          >
            ×
          </button>
        </div>
      )}

      {!editingMessage && linkPreview && (
        <div className="composerLinkPreviewStrip">
          <LinkPreviewCard preview={linkPreview} compact onDismiss={onDismissLinkPreview} />
        </div>
      )}

      {!editingMessage && replyingToMessage && (
        <div className="replyComposerBar">
          <div className="replyComposerContent">
            <span className="replyComposerTitle">
              <i className="fa-solid fa-reply" aria-hidden="true" /> Đang trả lời{' '}
              <strong>
                {replyingToMessage.user1 === currentUserId ? 'chính mình' : partnerFullname}
              </strong>
            </span>
            <span className="replyComposerSnippet">{summarizeMessageText(replyingToMessage)}</span>
          </div>
          <button
            type="button"
            className="replyComposerClose"
            aria-label="Hủy trả lời"
            onClick={onCancelReply}
          >
            ×
          </button>
        </div>
      )}

      <div className="inputMessage">
        {isRecordingVoice ? (
          <div className="voiceRecordingBar">
            <div className="voiceRecordingInfo">
              <span className="voiceRecDot" />
              <span className="voiceRecLabel">
                Đang ghi âm thoại • {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                {String(recordingSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <div className="voiceRecordingActions">
              <button type="button" className="voiceBtn cancel" onClick={onCancelVoice}>
                Hủy
              </button>
              <button type="button" className="voiceBtn send" onClick={() => void onSendVoice()}>
                <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                <span>Gửi thoại</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="attachMessage">
              <EmojiPickerButton
                placement="top-left"
                ariaLabel="Chèn emoji vào tin nhắn"
                onSelect={(emoji) =>
                  insertEmojiAtCursor(chatInputRef.current, inputText, emoji, onInputChange)
                }
              />
              <button
                type="button"
                className="attachFileBtn"
                onClick={() => fileInputRef.current?.click()}
                title="Đính kèm ảnh, video (≤25MB) hoặc tệp tin (≤10MB)"
                aria-label="Đính kèm ảnh, video hoặc tệp tin"
                disabled={isUploadingFiles}
              >
                <i className="fa-solid fa-paperclip"></i>
              </button>
              <button
                type="button"
                className="attachFileBtn voiceRecordTrigger"
                onClick={() => void onStartVoice()}
                title="Ghi âm tin nhắn thoại"
                aria-label="Ghi âm tin nhắn thoại"
                disabled={isUploadingFiles}
              >
                <i className="fa-solid fa-microphone"></i>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/mp4,video/webm,video/quicktime,video/ogg,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
                style={{ display: 'none' }}
                onChange={(e) => {
                  onFileSelect(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            <input
              ref={chatInputRef}
              type="text"
              placeholder={
                editingMessage
                  ? 'Nhập nội dung mới rồi nhấn Enter...'
                  : isUploadingFiles
                    ? 'Đang tải tệp lên...'
                    : 'Aa'
              }
              className="inputText"
              value={inputText}
              disabled={isUploadingFiles}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePrimarySubmit();
                if (e.key === 'Escape' && editingMessage && onCancelEdit) onCancelEdit();
              }}
            />
            <i
              className={`fa-solid ${
                isUploadingFiles
                  ? 'fa-spinner fa-spin'
                  : editingMessage
                    ? 'fa-check'
                    : 'fa-paper-plane'
              } sendMessage`}
              title={editingMessage ? 'Lưu chỉnh sửa' : 'Gửi tin nhắn'}
              onClick={handlePrimarySubmit}
            />
          </>
        )}
      </div>
    </>
  );
};

export default ChatComposer;
