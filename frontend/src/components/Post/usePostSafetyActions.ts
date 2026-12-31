import { useState } from 'react';
import api from '../../api/axios';
import { Post as PostType } from '../../types/post';
import { User } from '../../types/user';
import { toast } from '../../stores/toastStore';
import { extractEntityId, getApiErrorMessage, IdRef } from './postConstants';

interface UsePostSafetyActionsOptions {
  post: PostType;
  user: User | null | undefined;
  setAuthUser: (user: User | null) => void;
  removePostFromFeed: (postId: string) => void;
  onTogglePin?: (postId: string, pinned: boolean) => void;
  onCloseMenu: () => void;
  onMarkDeletedLocally: () => void;
}

export const usePostSafetyActions = ({
  post,
  user,
  setAuthUser,
  removePostFromFeed,
  onTogglePin,
  onCloseMenu,
  onMarkDeletedLocally,
}: UsePostSafetyActionsOptions) => {
  const [isSafetyBusy, setIsSafetyBusy] = useState(false);

  const handlePinPost = async () => {
    onCloseMenu();
    try {
      const res = await api.put(`/api/users/pin-post/${post._id}`);
      const nowPinned = Boolean(
        res.data?.pinnedPost && String(res.data.pinnedPost) === String(post._id)
      );
      if (user) setAuthUser({ ...user, pinnedPost: res.data?.pinnedPost || null });
      onTogglePin?.(post._id, nowPinned);
      toast.success(res.data?.message || (nowPinned ? 'Đã ghim bài viết!' : 'Đã bỏ ghim bài viết'));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể ghim bài viết.'));
    }
  };

  const handleMuteAuthor = async () => {
    if (!post.user?._id || !user || isSafetyBusy) return;
    onCloseMenu();
    setIsSafetyBusy(true);
    try {
      const res = await api.post(`/api/users/mute/${post.user._id}`);
      if (Array.isArray(res.data?.mutedUsers)) {
        setAuthUser({ ...user, mutedUsers: res.data.mutedUsers });
      }
      removePostFromFeed(post._id);
      onMarkDeletedLocally();
      toast.info(`Đã tắt tiếng @${post.user.username}. Bạn có thể mở lại trong Cài đặt.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tắt tiếng người dùng này.'));
    } finally {
      setIsSafetyBusy(false);
    }
  };

  const handleBlockAuthor = async () => {
    if (!post.user?._id || !user || isSafetyBusy) return;
    onCloseMenu();
    setIsSafetyBusy(true);
    try {
      const res = await api.post(`/api/users/block/${post.user._id}`);
      if (Array.isArray(res.data?.blockedUsers)) {
        setAuthUser({
          ...user,
          blockedUsers: res.data.blockedUsers,
          following: (user.following || []).filter(
            (item) => extractEntityId(item as IdRef) !== post.user?._id
          ),
        });
      }
      removePostFromFeed(post._id);
      onMarkDeletedLocally();
      toast.warning(`Đã chặn @${post.user.username}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể chặn người dùng này.'));
    } finally {
      setIsSafetyBusy(false);
    }
  };

  return {
    isSafetyBusy,
    handlePinPost,
    handleMuteAuthor,
    handleBlockAuthor,
  };
};
