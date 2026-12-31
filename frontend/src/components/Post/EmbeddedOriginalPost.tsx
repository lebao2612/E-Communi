import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Post as PostType } from '../../types/post';
import { formatTimeAgo } from '../../utils/dateUtils';
import RichText from '../RichText/RichText';

interface EmbeddedOriginalPostProps {
  originalPost: PostType | null;
}

const EmbeddedOriginalPost: React.FC<EmbeddedOriginalPostProps> = ({ originalPost }) => {
  const navigate = useNavigate();

  if (!originalPost) {
    return (
      <div className="embeddedPostDeleted">
        <i className="fa-regular fa-circle-xmark"></i>
        <span>Bài viết gốc không còn tồn tại</span>
      </div>
    );
  }

  const origImages = originalPost.images?.length
    ? originalPost.images
    : originalPost.image
      ? [originalPost.image]
      : [];
  const origText = originalPost.quoteText || originalPost.content || '';

  return (
    <div
      className="embeddedOriginalCard"
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/post/${originalPost._id}`);
      }}
      title="Mở bài viết gốc"
    >
      <div className="embeddedHeader">
        <img
          src={originalPost.user?.avatar}
          alt={originalPost.user?.fullname || 'Author'}
          loading="lazy"
          decoding="async"
          className="embeddedAva"
          onClick={(e) => {
            e.stopPropagation();
            if (originalPost.user?.username) {
              navigate(`/${originalPost.user.username}`);
            }
          }}
        />
        <div className="embeddedAuthorMeta">
          <span
            className="embeddedAuthorName"
            onClick={(e) => {
              e.stopPropagation();
              if (originalPost.user?.username) {
                navigate(`/${originalPost.user.username}`);
              }
            }}
          >
            {originalPost.user?.fullname}
          </span>
          <span className="embeddedAuthorHandle">@{originalPost.user?.username}</span>
          <span className="embeddedDate">
            · {originalPost.createdAt ? formatTimeAgo(originalPost.createdAt) : ''}
          </span>
        </div>
      </div>

      {origText && (
        <p className="embeddedContent">
          <RichText text={origText} />
        </p>
      )}

      {origImages.length > 0 && (
        <div className={`embeddedImagesPreview ${origImages.length > 1 ? 'multi' : 'single'}`}>
          {origImages.slice(0, 2).map((img, i) => (
            <div className="embeddedThumbWrap" key={`${img}-${i}`}>
              <img
                src={img}
                alt={`Original media ${i + 1}`}
                loading="lazy"
                decoding="async"
              />
              {i === 1 && origImages.length > 2 && (
                <span className="embeddedMoreBadge">+{origImages.length - 2}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default EmbeddedOriginalPost;
