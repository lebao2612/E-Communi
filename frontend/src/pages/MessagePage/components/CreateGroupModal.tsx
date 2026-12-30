import React, { useMemo, useState } from 'react';
import images from '../../../assets/images';
import { User } from '../../../types/user';
import { getApiErrorMessage } from '../../../utils/errorUtils';

interface CreateGroupModalProps {
  isOpen: boolean;
  users: User[];
  onClose: () => void;
  onCreate: (name: string, participantIds: string[]) => Promise<void>;
}

const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  users,
  onClose,
  onCreate,
}) => {
  const [groupName, setGroupName] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.fullname.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  }, [users, search]);

  if (!isOpen) return null;

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      setError('Vui lòng nhập tên nhóm.');
      return;
    }
    if (selectedIds.length < 2) {
      setError('Vui lòng chọn ít nhất 2 thành viên khác để tạo nhóm.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onCreate(groupName.trim(), selectedIds);
      setGroupName('');
      setSearch('');
      setSelectedIds([]);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tạo nhóm lúc này.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="groupModalOverlay" onClick={onClose}>
      <div className="groupModalCard" onClick={(e) => e.stopPropagation()}>
        <div className="groupModalHeader">
          <h3>
            <i className="fa-solid fa-users-line" /> Tạo nhóm trò chuyện
          </h3>
          <button type="button" className="groupModalClose" onClick={onClose} aria-label="Đóng">
            ×
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="groupModalBody">
          <label className="groupFieldLabel">Tên nhóm</label>
          <input
            type="text"
            className="groupTextInput"
            placeholder="VD: Team BChat Dev, Hội chạy bộ..."
            maxLength={80}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            autoFocus
          />

          <label className="groupFieldLabel">
            Chọn thành viên ({selectedIds.length} đã chọn • tối thiểu 2)
          </label>
          <input
            type="text"
            className="groupTextInput"
            placeholder="Tìm theo tên hoặc @username..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="groupMemberPickerList">
            {filteredUsers.map((u) => {
              const checked = selectedIds.includes(u._id);
              return (
                <button
                  key={u._id}
                  type="button"
                  className={`groupMemberOption ${checked ? 'selected' : ''}`}
                  onClick={() => toggleMember(u._id)}
                >
                  <img src={u.avatar || images.avaFriend} alt={u.fullname} />
                  <div className="memberOptionMeta">
                    <strong>{u.fullname}</strong>
                    <span>@{u.username}</span>
                  </div>
                  <i
                    className={`fa-solid ${checked ? 'fa-circle-check' : 'fa-circle'} pickCheckIcon`}
                  />
                </button>
              );
            })}
          </div>

          {error && <p className="groupModalError">{error}</p>}

          <div className="groupModalFooter">
            <button type="button" className="groupSecondaryBtn" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              className="groupPrimaryBtn"
              disabled={isSubmitting || !groupName.trim() || selectedIds.length < 2}
            >
              {isSubmitting ? 'Đang tạo...' : 'Tạo nhóm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateGroupModal;
