import React, { useMemo, useState } from 'react';
import images from '../../../assets/images';
import { ConversationItem } from '../../../types/message';
import { User } from '../../../types/user';
import { getApiErrorMessage } from '../../../utils/errorUtils';

interface GroupInfoModalProps {
  isOpen: boolean;
  group: ConversationItem | null;
  currentUserId?: string;
  allUsers: User[];
  onClose: () => void;
  onRename: (groupId: string, name: string) => Promise<void>;
  onAddMembers: (groupId: string, memberIds: string[]) => Promise<void>;
  onRemoveOrLeave: (groupId: string, memberId: string, isSelf: boolean) => Promise<void>;
}

const GroupInfoModal: React.FC<GroupInfoModalProps> = ({
  isOpen,
  group,
  currentUserId,
  allUsers,
  onClose,
  onRename,
  onAddMembers,
  onRemoveOrLeave,
}) => {
  const [nameInput, setNameInput] = useState(group?.name || '');
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberIdSet = useMemo(
    () => new Set((group?.participants || []).map((p) => p._id)),
    [group?.participants]
  );

  const addableUsers = useMemo(
    () => allUsers.filter((u) => !memberIdSet.has(u._id)),
    [allUsers, memberIdSet]
  );

  if (!isOpen || !group) return null;

  const isAdmin = Boolean(currentUserId && (group.admins || []).includes(currentUserId));

  const handleSaveName = async () => {
    if (!nameInput.trim() || nameInput.trim() === group.name) return;
    setBusy(true);
    setError(null);
    try {
      await onRename(group._id, nameInput.trim());
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể đổi tên nhóm.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAdd = async () => {
    if (selectedAddIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await onAddMembers(group._id, selectedAddIds);
      setSelectedAddIds([]);
      setShowAddPicker(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể thêm thành viên.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (memberId: string, isSelf: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await onRemoveOrLeave(group._id, memberId, isSelf);
      if (isSelf) onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Thao tác thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="groupModalOverlay" onClick={onClose}>
      <div className="groupModalCard" onClick={(e) => e.stopPropagation()}>
        <div className="groupModalHeader">
          <h3>
            <i className="fa-solid fa-circle-info" /> Thông tin nhóm
          </h3>
          <button type="button" className="groupModalClose" onClick={onClose} aria-label="Đóng">
            ×
          </button>
        </div>

        <div className="groupModalBody">
          {isAdmin && (
            <div className="groupRenameRow">
              <input
                type="text"
                className="groupTextInput"
                value={nameInput}
                maxLength={80}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Tên nhóm..."
              />
              <button
                type="button"
                className="groupPrimaryBtn"
                disabled={busy || !nameInput.trim() || nameInput.trim() === group.name}
                onClick={() => void handleSaveName()}
              >
                Lưu tên
              </button>
            </div>
          )}

          <div className="groupMembersHeaderRow">
            <span className="groupFieldLabel">
              Thành viên ({(group.participants || []).length})
            </span>
            {isAdmin && addableUsers.length > 0 && (
              <button
                type="button"
                className="groupMiniBtn"
                onClick={() => setShowAddPicker((prev) => !prev)}
              >
                <i className="fa-solid fa-user-plus" /> {showAddPicker ? 'Đóng' : 'Thêm người'}
              </button>
            )}
          </div>

          {showAddPicker && (
            <div className="groupAddBox">
              <div className="groupMemberPickerList compact">
                {addableUsers.map((u) => {
                  const picked = selectedAddIds.includes(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      className={`groupMemberOption ${picked ? 'selected' : ''}`}
                      onClick={() =>
                        setSelectedAddIds((prev) =>
                          prev.includes(u._id)
                            ? prev.filter((id) => id !== u._id)
                            : [...prev, u._id]
                        )
                      }
                    >
                      <img src={u.avatar || images.avaFriend} alt={u.fullname} />
                      <div className="memberOptionMeta">
                        <strong>{u.fullname}</strong>
                        <span>@{u.username}</span>
                      </div>
                      <i
                        className={`fa-solid ${picked ? 'fa-circle-check' : 'fa-circle'} pickCheckIcon`}
                      />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="groupPrimaryBtn fullWidth"
                disabled={busy || selectedAddIds.length === 0}
                onClick={() => void handleConfirmAdd()}
              >
                Thêm {selectedAddIds.length} thành viên
              </button>
            </div>
          )}

          <div className="groupMemberPickerList">
            {(group.participants || []).map((member) => {
              const memberIsAdmin = (group.admins || []).includes(member._id);
              const isSelf = member._id === currentUserId;
              return (
                <div key={member._id} className="groupMemberRow">
                  <img src={member.avatar || images.avaFriend} alt={member.fullname} />
                  <div className="memberOptionMeta">
                    <strong>
                      {member.fullname} {isSelf ? '(Bạn)' : ''}
                    </strong>
                    <span>
                      @{member.username} {memberIsAdmin ? '• Quản trị viên' : ''}
                    </span>
                  </div>
                  {isAdmin && !isSelf && (
                    <button
                      type="button"
                      className="groupDangerMiniBtn"
                      disabled={busy}
                      onClick={() => void handleRemove(member._id, false)}
                    >
                      Mời ra
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {error && <p className="groupModalError">{error}</p>}

          {currentUserId && (
            <div className="groupModalFooter">
              <button
                type="button"
                className="groupDangerBtn"
                disabled={busy}
                onClick={() => void handleRemove(currentUserId, true)}
              >
                <i className="fa-solid fa-right-from-bracket" /> Rời khỏi nhóm
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GroupInfoModal;
