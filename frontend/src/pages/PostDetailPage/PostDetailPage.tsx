import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { Post as PostType } from '../../types/post';
import Post from '../../components/Post/Post';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import NotFoundState from '../../components/NotFoundState/NotFoundState';
import { useAuth } from '../../hooks/useAuth';
import './PostDetailPage.scss';

const PostDetailPage: React.FC = () => {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [postState, setPostState] = useState<{ id: string; data: PostType } | null>(null);
  const [loadedPostId, setLoadedPostId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ id: string; message: string } | null>(null);

  const post = postState && postState.id === postId ? postState.data : null;
  const isLoading = Boolean(postId) && loadedPostId !== postId;
  const error = errorState && errorState.id === postId ? errorState.message : null;

  const handleGoBack = useCallback(() => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  }, [navigate]);

  useEffect(() => {
    if (!postId) return;
    let cancelled = false;

    api
      .get<{ message: string; post: PostType }>(`/api/posts/detail/${postId}`)
      .then((res) => {
        if (cancelled) return;
        setPostState({ id: postId, data: res.data.post });
        setErrorState(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to fetch post detail:', err);
        setErrorState({ id: postId, message: 'Bài viết không tồn tại hoặc đã bị xóa.' });
      })
      .finally(() => {
        if (!cancelled) setLoadedPostId(postId);
      });

    return () => {
      cancelled = true;
    };
  }, [postId]);

  return (
    <div className="postDetailPage">
      {/* Full-width aligned top navigation bar so Back sits cleanly on the outer left */}
      <div className="postDetailTopBar">
        <button type="button" className="backBtn" onClick={handleGoBack}>
          <i className="fa-solid fa-arrow-left"></i>
          <span>Quay lại</span>
        </button>

        <div className="topBarCenter">
          <span className="pageTitle">Chi tiết bài viết</span>
        </div>

        <div className="topBarRight">
          {post?.user?.username && (
            <button
              type="button"
              className="authorQuickBtn"
              onClick={() => navigate(`/${post.user!.username}`)}
            >
              <span>Trang cá nhân @{post.user.username}</span>
              <i className="fa-solid fa-arrow-up-right-from-square"></i>
            </button>
          )}
        </div>
      </div>

      <div className="postDetailContainer">
        {isLoading && <PostSkeleton count={1} />}

        {!isLoading && error && <NotFoundState type="post" description={error} compact />}

        {!isLoading && !error && post && (
          <div className="postWrapper">
            <Post
              post={post}
              currentUserAvatar={user?.avatar}
              onPostUpdated={(updated) =>
                setPostState((prev) =>
                  prev ? { ...prev, data: { ...prev.data, ...updated } } : null
                )
              }
              onPostDeleted={() => navigate('/')}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default PostDetailPage;
