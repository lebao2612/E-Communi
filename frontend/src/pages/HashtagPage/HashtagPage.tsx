import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { Post as PostType } from '../../types/post';
import Post from '../../components/Post/Post';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import { useAuth } from '../../contexts/AuthContext';
import { getApiErrorMessage } from '../../utils/errorUtils';
import './hashtag.scss';

const PAGE_LIMIT = 10;

const HashtagPage = () => {
    const { tag } = useParams<{ tag: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();

    const normalizedTag = (tag || '').replace(/^#+/, '').trim().toLowerCase();

    const [posts, setPosts] = useState<PostType[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchPosts = useCallback(async (cursor: string | null = null) => {
        if (!normalizedTag) return;
        if (cursor) {
            setIsLoadingMore(true);
        } else {
            setIsLoading(true);
            setError(null);
        }

        try {
            const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });
            if (cursor) params.set('cursor', cursor);
            const res = await api.get(
                `/api/posts/hashtag/${encodeURIComponent(normalizedTag)}?${params.toString()}`
            );
            const batch: PostType[] = res.data?.data || [];
            setPosts((prev) => (cursor ? [...prev, ...batch] : batch));
            setNextCursor(res.data?.nextCursor ?? null);
            setHasMore(Boolean(res.data?.hasMore));
        } catch (err: unknown) {
            console.error('Failed to load hashtag posts:', err);
            setError(getApiErrorMessage(err, 'Không thể tải bài viết theo chủ đề này.'));
        } finally {
            setIsLoading(false);
            setIsLoadingMore(false);
        }
    }, [normalizedTag]);

    useEffect(() => {
        void fetchPosts(null);
    }, [fetchPosts]);

    return (
        <div className="hashtagPage">
            <div className="hashtagContainer">
                <div className="hashtagHeader">
                    <button
                        type="button"
                        className="backHomeBtn"
                        onClick={() => navigate('/')}
                    >
                        <i className="fa-solid fa-arrow-left"></i>
                        <span>Bảng tin</span>
                    </button>
                    <div className="hashtagTitleWrap">
                        <h1>#{normalizedTag}</h1>
                        <p>
                            {isLoading
                                ? 'Đang tìm bài viết...'
                                : `${posts.length}${hasMore ? '+' : ''} bài viết với chủ đề này`}
                        </p>
                    </div>
                </div>

                {error && <div className="hashtagStatus error">{error}</div>}

                {isLoading && <PostSkeleton count={3} />}

                {!isLoading && !error && posts.length === 0 && (
                    <div className="hashtagEmptyState">
                        <i className="fa-solid fa-hashtag"></i>
                        <h3>Chưa có bài viết nào chứa #{normalizedTag}</h3>
                        <p>Hãy tạo bài viết mới kèm #{normalizedTag} để bắt đầu cuộc thảo luận!</p>
                        <button type="button" onClick={() => navigate('/')}>
                            Quay lại Trang chủ
                        </button>
                    </div>
                )}

                <div className="hashtagPostsList">
                    {posts.map((post) => (
                        <Post
                            key={post._id}
                            post={post}
                            currentUserAvatar={user?.avatar}
                            onPostDeleted={(deletedId) =>
                                setPosts((prev) => prev.filter((item) => item._id !== deletedId))
                            }
                            onPostUpdated={(updated) =>
                                setPosts((prev) =>
                                    prev.map((item) => (item._id === updated._id ? { ...item, ...updated } : item))
                                )
                            }
                        />
                    ))}
                </div>

                {hasMore && (
                    <div className="hashtagLoadMoreWrap">
                        <button
                            type="button"
                            className="loadMoreBtn"
                            disabled={isLoadingMore}
                            onClick={() => void fetchPosts(nextCursor)}
                        >
                            {isLoadingMore ? 'Đang tải thêm...' : 'Xem thêm bài viết'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default HashtagPage;
