import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { User } from '../types/user';
import { Post } from '../types/post';
import { useAuth } from '../hooks/useAuth';
import { useAuthStore } from '../stores/authStore';
import { toast } from '../stores/toastStore';
import { extractEntityId, getApiErrorMessage, IdRef } from '../utils/errorUtils';

export const useProfileLogic = () => {
  const { username } = useParams();
  const navigate = useNavigate();
  const { user: userLogin } = useAuth(); // Global logged in user
  const setAuthUser = useAuthStore((state) => state.setUser);

  const [userParam, setUserParam] = useState<User>();
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [isPrivateRestricted, setIsPrivateRestricted] = useState<boolean>(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(true);
  const [profileError, setProfileError] = useState<'not_found' | 'error' | null>(null);
  const [prevUsername, setPrevUsername] = useState(username);

  if (username !== prevUsername) {
    setPrevUsername(username);
    setIsLoadingProfile(Boolean(username));
    setProfileError(null);
    setUserParam(undefined);
    setUserPosts([]);
    setIsPrivateRestricted(false);
  }

  useEffect(() => {
    if (!username) return;
    let cancelled = false;

    api
      .get(`/api/users/${username}`)
      .then((response) => {
        if (cancelled) return;
        if (response.data && response.data._id) {
          setUserParam(response.data);
        } else {
          setProfileError('not_found');
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Error: ', error);
        const status = error?.response?.status;
        if (status === 404 || status === 400) {
          setProfileError('not_found');
        } else {
          setProfileError('error');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingProfile(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [username]);

  useEffect(() => {
    if (!userParam?._id) return;
    api
      .get('/api/posts/getPostById', {
        params: { userId: userParam._id, user: userParam._id },
      })
      .then((response) => {
        setUserPosts(response.data.data || []);
        setIsPrivateRestricted(Boolean(response.data?.isPrivateRestricted));
      })
      .catch((error) => {
        console.log('Error: ', error);
      });
  }, [userParam?._id]);

  const [love, setLove] = useState(false);

  const handleClickLove = () => {
    setLove(!love);
  };

  function handleButtonMessage(userid: string) {
    navigate(`/message/${userid}`);
  }

  const handleAvatarUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<string | null> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return null;

    const formData = new FormData();
    formData.append('image', file);

    try {
      const uploadRes = await api.post('/api/uploads/upload', formData);
      return uploadRes.data.imageUrl || null;
    } catch (error: unknown) {
      console.error('Avatar upload failed:', error);
      toast.error(getApiErrorMessage(error, 'Tải ảnh đại diện thất bại. Vui lòng thử lại.'));
      return null;
    }
  };

  const handleCoverUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<string | null> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return null;

    const formData = new FormData();
    formData.append('image', file);

    try {
      const uploadRes = await api.post('/api/uploads/upload', formData);
      return uploadRes.data.imageUrl || null;
    } catch (error: unknown) {
      console.error('Cover image upload failed:', error);
      toast.error(getApiErrorMessage(error, 'Tải ảnh bìa thất bại. Vui lòng thử lại.'));
      return null;
    }
  };

  const handleButtonChangeProfile = () => {
    navigate('/changeprofile');
  };

  const handleSaveProfile = (fullname: string, username: string, userBio: string) => {
    api
      .patch('/api/users/me', {
        fullname,
        bio: userBio,
      })
      .then((response) => {
        if (response.data && userLogin) {
          setAuthUser({ ...userLogin, ...response.data });
        }
        toast.success('Cập nhật thông tin thành công!');
        navigate(`/${username}`);
      })
      .catch((error) => {
        console.log('Update profile failed: ', error);
        toast.error('Không thể cập nhật thông tin. Vui lòng thử lại.');
      });
  };

  const updateUserAvatar = async (avatarUrl: string) => {
    try {
      const res = await api.patch('/api/users/me', { avatar: avatarUrl });
      if (userLogin) {
        setAuthUser({ ...userLogin, ...(res.data || {}), avatar: avatarUrl });
      }
      toast.success('Đã cập nhật ảnh đại diện!');
    } catch (error) {
      console.error('Failed to update user avatar:', error);
      toast.error('Cập nhật ảnh đại diện thất bại.');
    }
  };

  const updateUserCover = async (coverImageUrl: string) => {
    try {
      const res = await api.patch('/api/users/me', { coverImage: coverImageUrl });
      if (userLogin) {
        setAuthUser({ ...userLogin, ...(res.data || {}), coverImage: coverImageUrl });
      }
      toast.success('Đã cập nhật ảnh bìa thành công!');
    } catch (error) {
      console.error('Failed to update user cover image:', error);
      toast.error('Cập nhật ảnh bìa thất bại.');
    }
  };

  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);

  useEffect(() => {
    if (userParam?._id) {
      api
        .get(`/api/users/followers/${userParam._id}`)
        .then((res) => setFollowers(res.data))
        .catch((err) => console.error(err));

      api
        .get(`/api/users/following/${userParam._id}`)
        .then((res) => setFollowing(res.data))
        .catch((err) => console.error(err));
    }
  }, [userParam?._id]);

  const handleFollow = async () => {
    if (!userParam?._id || !userLogin?._id) return;
    const prevFollowers = followers;
    const prevFollowing = userLogin.following || [];
    const targetId = userParam._id;

    setFollowers((prev) =>
      prev.some((u) => u._id === userLogin._id) ? prev : [...prev, userLogin]
    );
    setAuthUser({
      ...userLogin,
      following: prevFollowing.some((item) => extractEntityId(item as IdRef) === targetId)
        ? prevFollowing
        : [...prevFollowing, targetId],
    });

    try {
      await api.post(`/api/users/follow/${targetId}`);
    } catch (error) {
      console.error('Follow failed:', error);
      setFollowers(prevFollowers);
      setAuthUser({ ...userLogin, following: prevFollowing });
      toast.error(getApiErrorMessage(error, 'Không thể theo dõi người dùng này.'));
    }
  };

  const handleUnfollow = async () => {
    if (!userParam?._id || !userLogin?._id) return;
    const prevFollowers = followers;
    const prevFollowing = userLogin.following || [];
    const targetId = userParam._id;

    setFollowers((prev) => prev.filter((u) => u._id !== userLogin._id));
    setAuthUser({
      ...userLogin,
      following: prevFollowing.filter((item) => extractEntityId(item as IdRef) !== targetId),
    });

    try {
      await api.post(`/api/users/unfollow/${targetId}`);
    } catch (error) {
      console.error('Unfollow failed:', error);
      setFollowers(prevFollowers);
      setAuthUser({ ...userLogin, following: prevFollowing });
      toast.error(getApiErrorMessage(error, 'Không thể bỏ theo dõi người dùng này.'));
    }
  };

  return {
    username,
    userLogin,
    userParam,
    userPosts,
    setUserPosts,
    isPrivateRestricted,
    isLoadingProfile,
    profileError,
    love,
    handleClickLove,
    handleButtonMessage,
    handleAvatarUpload,
    updateUserAvatar,
    handleCoverUpload,
    updateUserCover,
    handleButtonChangeProfile,
    handleSaveProfile,
    setUserParam,
    followers,
    following,
    handleFollow,
    handleUnfollow,
  };
};
