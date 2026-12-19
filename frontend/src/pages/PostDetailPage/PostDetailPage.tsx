import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { Post as PostType } from '../../types/post';
import Post from '../../components/Post/Post';
import PostSkeleton from '../../components/PostSkeleton/PostSkeleton';
import { useAuth } from '../../contexts/AuthContext';
import './PostDetailPage.scss';

const PostDetailPage: React.FC = () => {
    const { postId } = useParams<{ postId: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [post, setPost] = useState<PostType | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const handleGoBack = useCallback(() => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate('/');
        }
    }, [navigate]);

    useEffect(() => {
        if (!postId) return;

        setIsLoading(true);
        setError(null);

        api.get<{ message: string; post: PostType }>(`/api/posts/detail/${postId}`)
            .then((res) => {
                setPost(res.data.post);
            })
            .catch((err) => {
                console.error('Failed to fetch post detail:', err);
                setError('Bài viết không tồn tại hoặc đã bị xóa.');
            })
            .finally(() => {
                setIsLoading(false);
            });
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

                {error && (
                    <div className="postErrorState">
                        <i className="fa-solid fa-circle-exclamation"></i>
                        <p>{error}</p>
                        <button type="button" className="homeBtn" onClick={() => navigate('/')}>
                            Trở về Trang chủ
                        </button>
                    </div>
                )}

                {!isLoading && !error && post && (
                    <div className="postWrapper">
                        <Post
                            post={post}
                            currentUserAvatar={user?.avatar}
                            onPostUpdated={(updated) => setPost((prev) => (prev ? { ...prev, ...updated } : updated))}
                            onPostDeleted={() => navigate('/')}
                        />
                    </div>
                )}
            </div>
        </div>
    );
};

export default PostDetailPage;
