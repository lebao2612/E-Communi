import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import './profile.scss';
import { useProfileLogic } from '../../scripts/profile';
import Post from '../../components/Post/Post';
import api from '../../api/axios';
import { useAuthStore } from '../../stores/authStore';
import images from '../../assets/images';

type FollowModalTab = 'followers' | 'following';

const Profile = () => {

    const {
        userLogin,
        userParam,
        userPosts,
        handleButtonMessage,
        handleAvatarUpload,
        handleButtonChangeProfile,
        setUserParam,
        updateUserAvatar,
        followers,
        following,
        handleFollow,
        handleUnfollow,
    } = useProfileLogic();

    const navigate = useNavigate();
    const setAuthUser = useAuthStore((state) => state.setUser);
    const [followModalTab, setFollowModalTab] = useState<FollowModalTab | null>(null);
    const [modalFollowBusy, setModalFollowBusy] = useState<Record<string, boolean>>({});

    const myFollowingIds = useMemo(() => {
        const list = userLogin?.following || [];
        return new Set(
            list.map((item: any) => (typeof item === 'string' ? item : item?._id)).filter(Boolean)
        );
    }, [userLogin?.following]);

    useEffect(() => {
        if (!followModalTab) return;
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setFollowModalTab(null);
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [followModalTab]);

    const handleModalToggleFollow = async (targetUserId: string) => {
        if (!userLogin || targetUserId === userLogin._id || modalFollowBusy[targetUserId]) return;
        const currentlyFollowing = myFollowingIds.has(targetUserId);
        setModalFollowBusy((prev) => ({ ...prev, [targetUserId]: true }));

        try {
            if (currentlyFollowing) {
                await api.post(`/api/users/unfollow/${targetUserId}`);
                const nextFollowing = (userLogin.following || []).filter(
                    (item: any) => (typeof item === 'string' ? item : item?._id) !== targetUserId
                );
                setAuthUser({ ...userLogin, following: nextFollowing });
            } else {
                await api.post(`/api/users/follow/${targetUserId}`);
                const nextFollowing = [...(userLogin.following || []), targetUserId];
                setAuthUser({ ...userLogin, following: nextFollowing });
            }
        } catch (err) {
            console.error('Modal follow toggle failed:', err);
        } finally {
            setModalFollowBusy((prev) => ({ ...prev, [targetUserId]: false }));
        }
    };

    const modalUsersList = followModalTab === 'followers' ? followers : following;

    const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const imageUrl = await handleAvatarUpload(event);
        if (imageUrl) {
            await updateUserAvatar(imageUrl);
            setUserParam((prev: any) => prev ? { ...prev, avatar: imageUrl } : undefined);
        }
    };

    return (
        <div className='profilePage'>
            {userParam && (
                <div>
                    <div className='media-container'>
                        <img src={userParam.coverImage} alt='background' className='backgroundImg' />
                        <div className='infoGroup'>
                            <div className='avaGroup'>
                                <div className='avaPr'>
                                    <img src={userParam.avatar} alt='avatar' className='avatarUser' />
                                    {userLogin?._id === userParam._id && (
                                        <>
                                            <input
                                                type="file"
                                                id="avatar-upload"
                                                style={{ display: 'none' }}
                                                accept="image/*"
                                                onChange={handleAvatarChange}
                                            />
                                            <label htmlFor="avatar-upload">
                                                <i className="fa-solid fa-camera" style={{ cursor: 'pointer' }}></i>
                                            </label>
                                        </>
                                    )}
                                    {/* <i className="fa-solid fa-camera"></i> */}
                                </div>
                                <div className='namePr'>
                                    <p className='name'>{userParam.fullname}</p>
                                    <p className='username'>@{userParam.username}</p>
                                    <div className='followInfo'>
                                        <p
                                            className='followers clickableStat'
                                            onClick={() => setFollowModalTab('followers')}
                                            title='Xem danh sách người theo dõi'
                                        >
                                            <span className='bold'>{followers.length}</span> followers
                                        </p>
                                        <p
                                            className='following clickableStat'
                                            onClick={() => setFollowModalTab('following')}
                                            title='Xem danh sách đang theo dõi'
                                        >
                                            <span className='bold'>{following.length}</span> following
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {userLogin?._id === userParam._id ?
                                (<div className='changeProfile'>
                                    <i className="fa-solid fa-pen"></i>
                                    <p className='' onClick={() => handleButtonChangeProfile()}>Chỉnh sửa profile</p>
                                </div>) :
                                (<div className='actionButtons'>
                                    <div className='messageFriend'>
                                        <i className="fa-solid fa-message"></i>
                                        <p
                                            className=''
                                            onClick={() => handleButtonMessage(userParam._id)}
                                        >
                                            Nhắn tin
                                        </p>
                                    </div>
                                    {followers.some(u => u._id === userLogin?._id) ? (
                                        <div className='unfollowBtn' onClick={handleUnfollow}>
                                            <i className="fa-solid fa-user-minus"></i>
                                            <p>Unfollow</p>
                                        </div>
                                    ) : (
                                        <div className='followBtn' onClick={handleFollow}>
                                            <i className="fa-solid fa-user-plus"></i>
                                            <p>Follow</p>
                                        </div>
                                    )}
                                </div>)
                            }
                        </div>
                    </div>
                    <div className='listPost'>
                        <div className='friendInfo'>
                            <div className='generalInfo'>
                                <h3 className=''>Giới thiệu</h3>
                                <ul className='introGroup'>
                                    {userParam.bio && (
                                        <li>
                                            <i className="fa-solid fa-info"></i>
                                            <p>{userParam.bio}</p>
                                        </li>
                                    )}
                                </ul>
                            </div>

                            <div className='generalInfo'>
                                <h3 className=''>Ảnh</h3>
                                <ul className='picGroup'>
                                    {
                                        userPosts.map((postPic) => (postPic.images && postPic.images.length > 0 &&
                                            <li
                                                className='eachPic'
                                                key={postPic._id}
                                                onClick={() => navigate(`/post/${postPic._id}`)}
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <img src={postPic.images[0]} className='picPost' alt='picImg' />
                                            </li>
                                        ))
                                    }
                                </ul>
                            </div>
                        </div>


                        <div className="newfeed">
                            {userPosts.length === 0 ? (
                                <div className='emptyPost'>
                                    <i className="iconEmpty fa-solid fa-circle-exclamation"></i>
                                    <p className='textEmpty'>No post</p>
                                </div>
                            ) : (
                                userPosts.map((post) => (
                                    <Post
                                        key={post._id}
                                        post={post}
                                        currentUserAvatar={userLogin?.avatar}
                                    />
                                )))}
                        </div>
                    </div>
                </div>
            )}

            {followModalTab && (
                <div className='followModalOverlay' onClick={() => setFollowModalTab(null)}>
                    <div className='followModal' onClick={(e) => e.stopPropagation()}>
                        <div className='followModalHeader'>
                            <div className='followModalTabs'>
                                <button
                                    type='button'
                                    className={followModalTab === 'followers' ? 'active' : ''}
                                    onClick={() => setFollowModalTab('followers')}
                                >
                                    Followers ({followers.length})
                                </button>
                                <button
                                    type='button'
                                    className={followModalTab === 'following' ? 'active' : ''}
                                    onClick={() => setFollowModalTab('following')}
                                >
                                    Following ({following.length})
                                </button>
                            </div>
                            <button
                                type='button'
                                className='followModalClose'
                                onClick={() => setFollowModalTab(null)}
                                aria-label='Đóng'
                            >
                                ×
                            </button>
                        </div>

                        <div className='followModalBody'>
                            {modalUsersList.length === 0 ? (
                                <p className='followModalEmpty'>
                                    {followModalTab === 'followers'
                                        ? 'Chưa có người theo dõi nào.'
                                        : 'Chưa theo dõi tài khoản nào.'}
                                </p>
                            ) : (
                                modalUsersList.map((member: any) => {
                                    const isSelf = member._id === userLogin?._id;
                                    const isFollowingMember = myFollowingIds.has(member._id);
                                    const isBusy = Boolean(modalFollowBusy[member._id]);

                                    return (
                                        <div className='followModalUserRow' key={member._id}>
                                            <div
                                                className='memberIdentity'
                                                onClick={() => {
                                                    setFollowModalTab(null);
                                                    navigate(`/${member.username}`);
                                                }}
                                            >
                                                <img
                                                    src={member.avatar || images.avaFriend}
                                                    alt={member.fullname}
                                                    className='memberAva'
                                                />
                                                <div className='memberMeta'>
                                                    <p className='memberName'>{member.fullname}</p>
                                                    <p className='memberUsername'>@{member.username}</p>
                                                </div>
                                            </div>
                                            {!isSelf && userLogin && (
                                                <button
                                                    type='button'
                                                    className={`memberFollowBtn ${isFollowingMember ? 'following' : ''}`}
                                                    disabled={isBusy}
                                                    onClick={() => void handleModalToggleFollow(member._id)}
                                                >
                                                    {isFollowingMember ? 'Đang theo dõi' : 'Theo dõi'}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

        </div>

    )
}


export default Profile;