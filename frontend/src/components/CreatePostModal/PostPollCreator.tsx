import React from 'react';
import CustomSelect, { CustomSelectOption } from '../CustomSelect/CustomSelect';

const POLL_DURATION_OPTIONS: CustomSelectOption<number>[] = [
  { value: 24, label: '1 ngày', shortLabel: 'Thời hạn: 1 ngày', icon: 'fa-regular fa-clock' },
  { value: 72, label: '3 ngày', shortLabel: 'Thời hạn: 3 ngày', icon: 'fa-regular fa-clock' },
  { value: 168, label: '7 ngày', shortLabel: 'Thời hạn: 7 ngày', icon: 'fa-regular fa-clock' },
];

interface PostPollCreatorProps {
  pollOptions: string[];
  pollDurationHours: number;
  onOptionChange: (index: number, value: string) => void;
  onAddOption: () => void;
  onRemoveOption: (index: number) => void;
  onDurationChange: (hours: number) => void;
  onClose: () => void;
}

const PostPollCreator: React.FC<PostPollCreatorProps> = ({
  pollOptions,
  pollDurationHours,
  onOptionChange,
  onAddOption,
  onRemoveOption,
  onDurationChange,
  onClose,
}) => (
  <div className="poll-creator-box">
    <div className="poll-creator-header">
      <span>
        <i className="fa-solid fa-square-poll-horizontal"></i> Tạo cuộc bình chọn
      </span>
      <button type="button" className="poll-close-btn" onClick={onClose}>
        Gỡ bình chọn
      </button>
    </div>
    <div className="poll-options-list">
      {pollOptions.map((option, idx) => (
        <div className="poll-option-row" key={`poll-opt-${idx}`}>
          <input
            type="text"
            maxLength={100}
            placeholder={`Lựa chọn ${idx + 1}${idx < 2 ? ' (bắt buộc)' : ' (tùy chọn)'}`}
            value={option}
            onChange={(e) => onOptionChange(idx, e.target.value)}
          />
          {pollOptions.length > 2 && (
            <button
              type="button"
              className="poll-remove-opt"
              aria-label="Xóa lựa chọn"
              onClick={() => onRemoveOption(idx)}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
    <div className="poll-creator-footer">
      {pollOptions.length < 4 ? (
        <button type="button" className="poll-add-opt-btn" onClick={onAddOption}>
          <i className="fa-solid fa-plus"></i> Thêm lựa chọn
        </button>
      ) : (
        <span className="poll-limit-note">Tối đa 4 lựa chọn</span>
      )}
      <CustomSelect
        value={pollDurationHours}
        options={POLL_DURATION_OPTIONS}
        onChange={onDurationChange}
        menuTitle="Thời hạn bình chọn"
        placement="top-right"
        compact
      />
    </div>
  </div>
);

export default PostPollCreator;
