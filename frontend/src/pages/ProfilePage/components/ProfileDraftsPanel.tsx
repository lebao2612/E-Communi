import React, { useEffect, useState } from 'react';
import api from '../../../api/axios';
import { Post as PostType } from '../../../types/post';
import { toast } from '../../../stores/toastStore';
import { getApiErrorMessage } from '../../../utils/errorUtils';

interface ProfileDraftsPanelProps {
  ownerId: string;
  onDraftPublished: (publishedPost: PostType) => void;
}

const ProfileDraftsPanel: React.FC<ProfileDraftsPanelProps> = ({ ownerId, onDraftPublished }) => {
  const [draftsState, setDraftsState] = useState<{ ownerId: string; items: PostType[] }>({
    ownerId: '',
    items: [],
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  const isLoading = draftsState.ownerId !== ownerId;
  const items = isLoading ? [] : draftsState.items;

  useEffect(() => {
    let cancelled = false;
    void api
      .get('/api/posts/mine/drafts')
      .then((res) => {
        if (!cancelled) {
          setDraftsState({
            ownerId,
            items: Array.isArray(res.data?.data) ? res.data.data : [],
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(getApiErrorMessage(err, 'Không thể tải danh sách bản nháp.'));
          setDraftsState({ ownerId, items: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ownerId]);

  const handlePublishNow = async (postId: string) => {
    setBusyId(postId);
    try {
      const res = await api.post(`/api/posts/${postId}/publish-now`);
      setDraftsState((prev) => ({
        ...prev,
        items: prev.items.filter((item) => item._id !== postId),
      }));
      if (res.data?.post) {
        onDraftPublished(res.data.post);
      }
      toast.success(res.data?.message || 'Đã xuất bản bài viết!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xuất bản bài viết này.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDraft = async (postId: string) => {
    setBusyId(postId);
    try {
      await api.delete(`/api/posts/${postId}`);
      setDraftsState((prev) => ({
        ...prev,
        items: prev.items.filter((item) => item._id !== postId),
      }));
      toast.success('Đã xóa bản nháp.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa bản nháp.'));
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="emptyPost">
        <p className="textEmpty">Đang tải bản nháp &amp; bài hẹn giờ...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="emptyPost">
        <i className="iconEmpty fa-regular fa-file-lines"></i>
        <p className="textEmpty">Chưa có bản nháp hoặc bài viết hẹn giờ nào</p>
      </div>
    );
  }

  return (
    <div className="profileDraftsList">
      {items.map((post) => {
        const isScheduled = post.status === 'scheduled';
        const mediaCount =
          (Array.isArray(post.media) && post.media.length) ||
          (Array.isArray(post.images) && post.images.length) ||
          0;
        return (
          <div className="profileDraftCard" key={post._id}>
            <div className="draftCardHeader">
              <span className={`draftStatusBadge ${isScheduled ? 'scheduled' : 'draft'}`}>
                <i className={isScheduled ? 'fa-regular fa-clock' : 'fa-regular fa-file-lines'} />
                {isScheduled && post.scheduledAt
                  ? `Hẹn giờ: ${new Date(post.scheduledAt).toLocaleString('vi-VN')}`
                  : 'Bản nháp'}
              </span>
              <span className="draftPrivacyMeta">
                {post.privacy === 'followers' ? 'Người theo dõi' : 'Công khai'}
              </span>
            </div>

            <p className="draftCardContent">
              {post.content || <em>(Bài viết chỉ có ảnh/video hoặc bình chọn)</em>}
            </p>

            <div className="draftCardFooter">
              <span className="draftExtrasMeta">
                {mediaCount > 0 ? `${mediaCount} tệp media` : ''}
                {mediaCount > 0 && post.poll ? ' • ' : ''}
                {post.poll ? 'Có bình chọn' : ''}
              </span>
              <div className="draftActionsRow">
                <button
                  type="button"
                  className="draftPublishBtn"
                  disabled={busyId === post._id}
                  onClick={() => void handlePublishNow(post._id)}
                >
                  {busyId === post._id ? 'Đang xử lý...' : 'Đăng ngay'}
                </button>
                <button
                  type="button"
                  className="draftDeleteBtn"
                  disabled={busyId === post._id}
                  onClick={() => void handleDeleteDraft(post._id)}
                >
                  Xóa
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ProfileDraftsPanel;
