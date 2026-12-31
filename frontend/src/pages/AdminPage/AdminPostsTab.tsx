import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import images from '../../assets/images';
import VerifiedBadge from '../../components/VerifiedBadge/VerifiedBadge';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

interface AdminPostItem {
  _id: string;
  content: string;
  privacy: string;
  status: string;
  imagesCount: number;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  user?: {
    _id: string;
    username: string;
    fullname: string;
    avatar?: string;
    isVerifiedBadge?: boolean;
  } | null;
}

const AdminPostsTab: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [postsState, setPostsState] = useState<{ key: string; items: AdminPostItem[] }>({
    key: '',
    items: [],
  });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reasonByPostId, setReasonByPostId] = useState<Record<string, string>>({});

  const requestKey = `posts:${submittedQuery}`;
  const isLoading = postsState.key !== requestKey;
  const posts = isLoading ? [] : postsState.items;

  useEffect(() => {
    let cancelled = false;
    void api
      .get('/api/admin/posts', { params: { q: submittedQuery, limit: 40 } })
      .then((res) => {
        if (!cancelled) {
          setPostsState({
            key: requestKey,
            items: Array.isArray(res.data?.posts) ? res.data.posts : [],
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(getApiErrorMessage(err, 'Không thể tải danh sách bài viết.'));
          setPostsState({ key: requestKey, items: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, submittedQuery]);

  const handleDeletePost = async (postId: string) => {
    setDeletingId(postId);
    try {
      const reason = (reasonByPostId[postId] || '').trim();
      const res = await api.delete(`/api/admin/posts/${postId}`, {
        data: { reason },
      });
      setPostsState((prev) => ({
        ...prev,
        items: prev.items.filter((p) => p._id !== postId),
      }));
      toast.success(res.data?.message || 'Đã xóa bài viết.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa bài viết này.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="adminUsersSection">
      <div className="adminUserSearchBar">
        <input
          type="text"
          placeholder="Tìm bài viết theo nội dung hoặc #hashtag (hỗ trợ không dấu)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setSubmittedQuery(query.trim());
          }}
        />
        <button type="button" onClick={() => setSubmittedQuery(query.trim())}>
          Tìm kiếm
        </button>
      </div>

      {isLoading ? (
        <p className="adminEmpty">Đang tải danh sách bài viết...</p>
      ) : posts.length === 0 ? (
        <p className="adminEmpty">Không có bài viết nào phù hợp.</p>
      ) : (
        <div className="adminUsersList">
          {posts.map((post) => (
            <div className="adminPostModCard" key={post._id}>
              <div className="adminPostHeaderRow">
                <div
                  className="adminUserIdentity"
                  onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
                >
                  <img
                    src={post.user?.avatar || images.avatar}
                    alt={post.user?.fullname || 'User'}
                  />
                  <div>
                    <strong>
                      {post.user?.fullname || 'Người dùng'}
                      <VerifiedBadge verified={post.user?.isVerifiedBadge} size="sm" />
                      {post.status !== 'published' && (
                        <span className="roleTag">{post.status}</span>
                      )}
                    </strong>
                    <span>
                      @{post.user?.username || 'unknown'} •{' '}
                      {new Date(post.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="modBtn neutral"
                  onClick={() => navigate(`/post/${post._id}`)}
                >
                  Xem bài
                </button>
              </div>

              <p className="adminPostSnippet">
                {post.content || <em>(Bài viết chỉ có media / bình chọn)</em>}
              </p>

              <div className="adminPostModFooter">
                <span className="adminPostStats">
                  <i className="fa-regular fa-heart" /> {post.likesCount} •{' '}
                  <i className="fa-regular fa-comment" /> {post.commentsCount}
                  {post.imagesCount > 0 ? ` • ${post.imagesCount} ảnh` : ''}
                </span>
                <div className="adminPostDeleteControls">
                  <input
                    type="text"
                    className="auditReasonInput"
                    placeholder="Lý do xóa (tùy chọn)"
                    value={reasonByPostId[post._id] || ''}
                    onChange={(e) =>
                      setReasonByPostId((prev) => ({ ...prev, [post._id]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    className="modBtn danger"
                    disabled={deletingId === post._id}
                    onClick={() => void handleDeletePost(post._id)}
                  >
                    {deletingId === post._id ? 'Đang xóa...' : 'Xóa bài viết'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminPostsTab;
