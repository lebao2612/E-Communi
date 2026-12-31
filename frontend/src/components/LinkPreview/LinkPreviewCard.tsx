import React from 'react';
import './LinkPreviewCard.scss';

export interface LinkPreviewData {
  url: string;
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
}

interface LinkPreviewCardProps {
  preview: LinkPreviewData;
  compact?: boolean;
  onDismiss?: () => void;
}

const LinkPreviewCard: React.FC<LinkPreviewCardProps> = ({
  preview,
  compact = false,
  onDismiss,
}) => {
  if (!preview?.url) return null;

  let displayHost = preview.siteName || '';
  if (!displayHost) {
    try {
      displayHost = new URL(preview.url).hostname.replace(/^www\./, '');
    } catch {
      displayHost = preview.url;
    }
  }

  return (
    <div className={`linkPreviewCard ${compact ? 'compact' : ''}`}>
      {onDismiss && (
        <button
          type="button"
          className="linkPreviewDismissBtn"
          aria-label="Ẩn bản xem trước liên kết"
          title="Ẩn xem trước"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDismiss();
          }}
        >
          ×
        </button>
      )}
      <a
        href={preview.url}
        target="_blank"
        rel="noopener noreferrer"
        className="linkPreviewAnchor"
        onClick={(e) => e.stopPropagation()}
      >
        {preview.image && (
          <div className="linkPreviewImageWrap">
            <img
              src={preview.image}
              alt={preview.title || displayHost}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
        )}
        <div className="linkPreviewMeta">
          <span className="linkPreviewSite">
            <i className="fa-solid fa-link" aria-hidden="true" />
            {displayHost}
          </span>
          <strong className="linkPreviewTitle">{preview.title || displayHost}</strong>
          {preview.description && <p className="linkPreviewDesc">{preview.description}</p>}
        </div>
      </a>
    </div>
  );
};

export default LinkPreviewCard;
