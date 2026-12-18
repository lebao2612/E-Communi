import React from 'react';
import './PostSkeleton.scss';

interface PostSkeletonProps {
    count?: number;
}

const PostSkeleton: React.FC<PostSkeletonProps> = ({ count = 2 }) => {
    return (
        <div className="post-skeleton-list" aria-busy="true" aria-label="Đang tải bài viết">
            {Array.from({ length: count }).map((_, idx) => (
                <div className="post-skeleton-card" key={`sk-${idx}`}>
                    <div className="sk-header">
                        <div className="sk-avatar shimmer"></div>
                        <div className="sk-meta">
                            <div className="sk-line short shimmer"></div>
                            <div className="sk-line medium shimmer"></div>
                        </div>
                    </div>
                    <div className="sk-body">
                        <div className="sk-line full shimmer"></div>
                        <div className="sk-line wide shimmer"></div>
                        <div className="sk-media shimmer"></div>
                    </div>
                    <div className="sk-actions">
                        <div className="sk-pill shimmer"></div>
                        <div className="sk-pill shimmer"></div>
                        <div className="sk-pill shimmer"></div>
                    </div>
                </div>
            ))}
        </div>
    );
};

export default PostSkeleton;
