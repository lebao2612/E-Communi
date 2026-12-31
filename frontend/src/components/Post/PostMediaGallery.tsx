import React, { useState, useEffect } from 'react';
import { PostMediaItem } from '../../types/post';

interface PostMediaGalleryProps {
  images: string[];
  videos: PostMediaItem[];
}

const PostMediaGallery: React.FC<PostMediaGalleryProps> = ({ images, videos }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const markImageFailed = (url: string) => {
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const renderSafeImage = (
    url: string,
    alt: string,
    index: number,
    extraClassName = ''
  ) => {
    if (failedUrls[url]) {
      return (
        <div
          key={`${url}-${index}`}
          className={`broken-post-img-fallback ${extraClassName}`}
          aria-label="Ảnh không còn khả dụng"
        >
          <i className="fa-regular fa-image" aria-hidden="true" />
          <span>Ảnh không còn khả dụng</span>
        </div>
      );
    }
    return (
      <img
        src={url}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={extraClassName || undefined}
        onClick={() => setLightboxIndex(index)}
        onError={() => markImageFailed(url)}
      />
    );
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setLightboxIndex((prev) => (prev !== null ? (prev + 1) % images.length : null));
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIndex((prev) =>
          prev !== null ? (prev - 1 + images.length) % images.length : null
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, images.length]);

  const renderImages = () => {
    if (!images || images.length === 0) return null;
    if (images.length === 1) {
      return renderSafeImage(images[0], 'Post', 0, 'img_content clickable-post-img');
    }
    if (images.length === 2) {
      return (
        <div className="post-images-grid-2">
          {renderSafeImage(images[0], 'Post 1', 0)}
          {renderSafeImage(images[1], 'Post 2', 1)}
        </div>
      );
    }
    const remainingCount = images.length - 3;
    return (
      <div className="post-images-grid-3">
        {renderSafeImage(images[0], 'Post 1', 0)}
        <div className="side-images">
          {renderSafeImage(images[1], 'Post 2', 1)}
          {remainingCount > 0 ? (
            <div className="more-images-container" onClick={() => setLightboxIndex(2)}>
              {renderSafeImage(images[2], 'Post 3', 2)}
              <div className="overlay">+{remainingCount}</div>
            </div>
          ) : (
            renderSafeImage(images[2], 'Post 3', 2)
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {renderImages()}

      {videos.length > 0 && (
        <div className="post-videos-wrap">
          {videos.map((vid, idx) => (
            <video
              key={`${vid.url}-${idx}`}
              src={vid.url}
              controls
              playsInline
              preload="metadata"
              className="post-video-player"
              onClick={(e) => e.stopPropagation()}
            />
          ))}
        </div>
      )}

      {lightboxIndex !== null && images.length > 0 && (
        <div className="post-lightbox-overlay" onClick={() => setLightboxIndex(null)}>
          <div className="post-lightbox-topbar" onClick={(e) => e.stopPropagation()}>
            <span className="lightbox-counter">
              {lightboxIndex + 1} / {images.length}
            </span>
            <button
              type="button"
              className="lightbox-close-btn"
              aria-label="Đóng xem ảnh"
              onClick={() => setLightboxIndex(null)}
            >
              ×
            </button>
          </div>

          <div className="post-lightbox-stage" onClick={(e) => e.stopPropagation()}>
            {images.length > 1 && (
              <button
                type="button"
                className="lightbox-nav-btn prev"
                aria-label="Ảnh trước"
                onClick={() =>
                  setLightboxIndex((lightboxIndex - 1 + images.length) % images.length)
                }
              >
                ‹
              </button>
            )}

            <img
              src={images[lightboxIndex]}
              alt={`Ảnh ${lightboxIndex + 1}`}
              className="lightbox-main-img"
            />

            {images.length > 1 && (
              <button
                type="button"
                className="lightbox-nav-btn next"
                aria-label="Ảnh tiếp theo"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % images.length)}
              >
                ›
              </button>
            )}
          </div>

          {images.length > 1 && (
            <div className="post-lightbox-thumbs" onClick={(e) => e.stopPropagation()}>
              {images.map((imgUrl, idx) => (
                <img
                  key={`${imgUrl}-${idx}`}
                  src={imgUrl}
                  alt={`Thumbnail ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className={idx === lightboxIndex ? 'thumb active' : 'thumb'}
                  onClick={() => setLightboxIndex(idx)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default PostMediaGallery;
