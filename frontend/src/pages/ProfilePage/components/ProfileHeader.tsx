import React, { RefObject } from 'react';
import { User } from '../../../types/user';
import VerifiedBadge from '../../../components/VerifiedBadge/VerifiedBadge';
import { hasCustomCoverImage } from '../../../utils/coverHelper';
import { FollowModalTab } from './profileMeta';

interface ProfileHeaderProps {
  userParam: User;
  userLogin: User | null | undefined;
  isOwnProfile: boolean;
  followers: User[];
  following: User[];
  isUploadingCover: boolean;
  showSafetyMenu: boolean;
  isSafetyBusy: boolean;
  isMutedProfile: boolean;
  isBlockedProfile: boolean;
  safetyMenuRef: RefObject<HTMLDivElement | null>;
  onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCoverChange: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onOpenFollowModal: (tab: FollowModalTab) => void;
  onEditProfile: () => void;
  onMessageUser: (userId: string) => void;
  onFollow: () => void;
  onUnfollow: () => void;
  onToggleSafetyMenu: () => void;
  onToggleMute: () => Promise<void>;
  onToggleBlock: () => Promise<void>;
  onOpenReport: () => void;
}

const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  userParam,
  userLogin,
  isOwnProfile,
  followers,
  following,
  isUploadingCover,
  showSafetyMenu,
  isSafetyBusy,
  isMutedProfile,
  isBlockedProfile,
  safetyMenuRef,
  onAvatarChange,
  onCoverChange,
  onOpenFollowModal,
  onEditProfile,
  onMessageUser,
  onFollow,
  onUnfollow,
  onToggleSafetyMenu,
  onToggleMute,
  onToggleBlock,
  onOpenReport,
}) => {
  return (
    <div className="media-container">
      <div className="coverBannerWrap">
        {hasCustomCoverImage(userParam.coverImage) ? (
          <img src={userParam.coverImage} alt="background" className="backgroundImg" />
        ) : (
          <div className="backgroundImg defaultCoverGradient" aria-label="Ảnh bìa mặc định" />
        )}
        {isOwnProfile && (
          <>
            <input
              type="file"
              id="cover-upload"
              style={{ display: 'none' }}
              accept="image/*"
              onChange={(e) => void onCoverChange(e)}
              disabled={isUploadingCover}
            />
            <label
              htmlFor="cover-upload"
              className={`coverUploadBtn ${isUploadingCover ? 'uploading' : ''}`}
              title="Thay đổi ảnh bìa"
            >
              <i
                className={`fa-solid ${isUploadingCover ? 'fa-spinner fa-spin' : 'fa-camera'}`}
              ></i>
              <span>{isUploadingCover ? 'Đang tải...' : 'Đổi ảnh bìa'}</span>
            </label>
          </>
        )}
      </div>

      <div className="infoGroup">
        <div className="avaGroup">
          <div className="avaPr">
            <img src={userParam.avatar} alt="avatar" className="avatarUser" />
            {userLogin?._id === userParam._id && (
              <>
                <input
                  type="file"
                  id="avatar-upload"
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={(e) => void onAvatarChange(e)}
                />
                <label htmlFor="avatar-upload">
                  <i className="fa-solid fa-camera" style={{ cursor: 'pointer' }}></i>
                </label>
              </>
            )}
          </div>
          <div className="namePr">
            <p className="name">
              {userParam.fullname}
              <VerifiedBadge verified={userParam.isVerifiedBadge} size="lg" />
            </p>
            <p className="username">@{userParam.username}</p>
            <div className="followInfo">
              <p
                className="followers clickableStat"
                onClick={() => onOpenFollowModal('followers')}
                title="Xem danh sách người theo dõi"
              >
                <span className="bold">{followers.length}</span> followers
              </p>
              <p
                className="following clickableStat"
                onClick={() => onOpenFollowModal('following')}
                title="Xem danh sách đang theo dõi"
              >
                <span className="bold">{following.length}</span> following
              </p>
            </div>
          </div>
        </div>

        {userLogin?._id === userParam._id ? (
          <div className="changeProfile">
            <i className="fa-solid fa-pen"></i>
            <p onClick={onEditProfile}>Chỉnh sửa profile</p>
          </div>
        ) : (
          <div className="actionButtons">
            <div className="messageFriend">
              <i className="fa-solid fa-message"></i>
              <p onClick={() => onMessageUser(userParam._id)}>Nhắn tin</p>
            </div>
            {followers.some((u) => u._id === userLogin?._id) ? (
              <div className="unfollowBtn" onClick={onUnfollow}>
                <i className="fa-solid fa-user-minus"></i>
                <p>Unfollow</p>
              </div>
            ) : (
              <div className="followBtn" onClick={onFollow}>
                <i className="fa-solid fa-user-plus"></i>
                <p>Follow</p>
              </div>
            )}
            <div className="profileSafetyMenuWrap" ref={safetyMenuRef}>
              <button
                type="button"
                className="profileSafetyBtn"
                aria-label="Tùy chọn an toàn"
                onClick={onToggleSafetyMenu}
              >
                <i className="fa-solid fa-ellipsis"></i>
              </button>
              {showSafetyMenu && (
                <div className="profileSafetyDropdown">
                  <button
                    type="button"
                    disabled={isSafetyBusy}
                    onClick={() => void onToggleMute()}
                  >
                    <i className="fa-solid fa-volume-xmark"></i>
                    <span>{isMutedProfile ? 'Mở tiếng tài khoản' : 'Tắt tiếng tài khoản'}</span>
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={isSafetyBusy}
                    onClick={() => void onToggleBlock()}
                  >
                    <i className="fa-solid fa-ban"></i>
                    <span>{isBlockedProfile ? 'Bỏ chặn người dùng' : 'Chặn người dùng'}</span>
                  </button>
                  <button type="button" className="danger" onClick={onOpenReport}>
                    <i className="fa-regular fa-flag"></i>
                    <span>Báo cáo tài khoản</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfileHeader;
