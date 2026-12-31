import React from 'react';

interface PostScheduleBarProps {
  scheduledAt: string;
  minDateTime: string;
  onChange: (value: string) => void;
  onClear: () => void;
}

const PostScheduleBar: React.FC<PostScheduleBarProps> = ({
  scheduledAt,
  minDateTime,
  onChange,
  onClear,
}) => {
  const formattedPreview = scheduledAt
    ? new Date(scheduledAt).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '';

  return (
    <div className="post-schedule-bar">
      <div className="schedule-bar-header">
        <span>
          <i className="fa-regular fa-clock" /> Hẹn giờ tự động đăng bài
        </span>
        <button type="button" className="schedule-clear-btn" onClick={onClear}>
          Hủy hẹn giờ
        </button>
      </div>
      <div className="schedule-input-row">
        <input
          type="datetime-local"
          className="schedule-datetime-input"
          min={minDateTime}
          value={scheduledAt}
          aria-label="Chọn ngày giờ đăng bài"
          onChange={(e) => onChange(e.target.value)}
        />
        {formattedPreview && (
          <span className="schedule-preview-text">Sẽ đăng lúc {formattedPreview}</span>
        )}
      </div>
    </div>
  );
};

export default PostScheduleBar;
