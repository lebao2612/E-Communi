import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { Post as PostType } from '../../types/post';
import Post from '../../components/Post/Post';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import { useAuth } from '../../hooks/useAuth';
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
  const [loadedTag, setLoadedTag] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState<{ tag: string; message: string } | null>(null);

  const isLoading = Boolean(normalizedTag) && loadedTag !== normalizedTag;
  const error = errorState?.tag === normalizedTag ? errorState.message : null;

  useEffect(() => {
    if (!normalizedTag) return;
    let cancelled = false;

    const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });
    api
      .get(`/api/posts/hashtag/${encodeURIComponent(normalizedTag)}?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setPosts(res.data?.data || []);
        setNextCursor(res.data?.nextCursor ?? null);
        setHasMore(Boolean(res.data?.hasMore));
        setErrorState(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('Failed to load hashtag posts:', err);
        setErrorState({
          tag: normalizedTag,
          message: getApiErrorMessage(err, 'Không thể tải bài viết theo chủ đề này.'),
        });
      })
      .finally(() => {
        if (!cancelled) setLoadedTag(normalizedTag);
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedTag]);

  const handleLoadMore = useCallback(async () => {
    if (!normalizedTag || !nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_LIMIT), cursor: nextCursor });
      const res = await api.get(
        `/api/posts/hashtag/${encodeURIComponent(normalizedTag)}?${params.toString()}`
      );
      const batch: PostType[] = res.data?.data || [];
      setPosts((prev) => [...prev, ...batch]);
      setNextCursor(res.data?.nextCursor ?? null);
      setHasMore(Boolean(res.data?.hasMore));
    } catch (err: unknown) {
      console.error('Failed to load hashtag posts:', err);
      setErrorState({
        tag: normalizedTag,
        message: getApiErrorMessage(err, 'Không thể tải bài viết theo chủ đề này.'),
      });
    } finally {
      setIsLoadingMore(false);
    }
  }, [normalizedTag, nextCursor, isLoadingMore]);

  return (
    <div className="hashtagPage">
      <div className="hashtagContainer">
        <div className="hashtagHeader">
          <button type="button" className="backHomeBtn" onClick={() => navigate('/')}>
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
              onClick={() => void handleLoadMore()}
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
