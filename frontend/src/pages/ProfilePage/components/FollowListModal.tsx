import React from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../../types/user';
import images from '../../../assets/images';
import { FollowModalTab } from './profileMeta';

interface FollowListModalProps {
  activeTab: FollowModalTab | null;
  followers: User[];
  following: User[];
  userLoginId?: string;
  myFollowingIds: Set<string>;
  busyMap: Record<string, boolean>;
  onChangeTab: (tab: FollowModalTab) => void;
  onClose: () => void;
  onToggleFollow: (targetUserId: string) => Promise<void>;
}

const FollowListModal: React.FC<FollowListModalProps> = ({
  activeTab,
  followers,
  following,
  userLoginId,
  myFollowingIds,
  busyMap,
  onChangeTab,
  onClose,
  onToggleFollow,
}) => {
  const navigate = useNavigate();

  if (!activeTab) return null;

  const modalUsersList = activeTab === 'followers' ? followers : following;

  return (
    <div className="followModalOverlay" onClick={onClose}>
      <div className="followModal" onClick={(e) => e.stopPropagation()}>
        <div className="followModalHeader">
          <div className="followModalTabs">
            <button
              type="button"
              className={activeTab === 'followers' ? 'active' : ''}
              onClick={() => onChangeTab('followers')}
            >
              Followers ({followers.length})
            </button>
            <button
              type="button"
              className={activeTab === 'following' ? 'active' : ''}
              onClick={() => onChangeTab('following')}
            >
              Following ({following.length})
            </button>
          </div>
          <button
            type="button"
            className="followModalClose"
            onClick={onClose}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>

        <div className="followModalBody">
          {modalUsersList.length === 0 ? (
            <p className="followModalEmpty">
              {activeTab === 'followers'
                ? 'Chưa có người theo dõi nào.'
                : 'Chưa theo dõi tài khoản nào.'}
            </p>
          ) : (
            modalUsersList.map((member) => {
              const isSelf = member._id === userLoginId;
              const isFollowingMember = myFollowingIds.has(member._id);
              const isBusy = Boolean(busyMap[member._id]);

              return (
                <div className="followModalUserRow" key={member._id}>
                  <div
                    className="memberIdentity"
                    onClick={() => {
                      onClose();
                      navigate(`/${member.username}`);
                    }}
                  >
                    <img
                      src={member.avatar || images.avaFriend}
                      alt={member.fullname}
                      className="memberAva"
                    />
                    <div className="memberMeta">
                      <p className="memberName">{member.fullname}</p>
                      <p className="memberUsername">@{member.username}</p>
                    </div>
                  </div>
                  {!isSelf && userLoginId && (
                    <button
                      type="button"
                      className={`memberFollowBtn ${isFollowingMember ? 'following' : ''}`}
                      disabled={isBusy}
                      onClick={() => void onToggleFollow(member._id)}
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
  );
};

export default FollowListModal;
