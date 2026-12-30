import { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useAuthStore } from '../../stores/authStore';
import { toast } from '../../stores/toastStore';
import { useNavigate } from 'react-router-dom';
import api, { setAccessToken } from '../../api/axios';
import images from '../../assets/images';
import {
    isNotificationSoundEnabled,
    setNotificationSoundEnabled,
    playNotificationSound,
} from '../../utils/notificationSound';
import { getApiErrorMessage } from '../../utils/errorUtils';
import './setting.scss';

interface SafetyUserItem {
    _id: string;
    username: string;
    fullname: string;
    avatar?: string;
}

const Setting = () => {
    const { logout, user } = useAuth();
    const setAuthUser = useAuthStore((state) => state.setUser);
    const navigate = useNavigate();

    const [showSafetyPanel, setShowSafetyPanel] = useState(false);
    const [blockedList, setBlockedList] = useState<SafetyUserItem[]>([]);
    const [mutedList, setMutedList] = useState<SafetyUserItem[]>([]);
    const [isLoadingSafety, setIsLoadingSafety] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isNotificationSoundEnabled());

    const handleToggleSound = () => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        setNotificationSoundEnabled(next);
        if (next) {
            playNotificationSound(0.25, true);
            toast.success('Đã bật âm thanh thông báo & tin nhắn.');
        } else {
            toast.info('Đã tắt âm thanh thông báo.');
        }
    };

    useEffect(() => {
        if (!showSafetyPanel) return;
        let cancelled = false;
        setIsLoadingSafety(true);
        api.get('/api/users/safety/lists')
            .then((res) => {
                if (!cancelled) {
                    setBlockedList(res.data?.blockedUsers || []);
                    setMutedList(res.data?.mutedUsers || []);
                }
            })
            .catch((err) => {
                console.error('Failed to load safety lists:', err);
                toast.error('Không thể tải danh sách chặn/tắt tiếng.');
            })
            .finally(() => {
                if (!cancelled) setIsLoadingSafety(false);
            });
        return () => {
            cancelled = true;
        };
    }, [showSafetyPanel]);

    const handleUnblockUser = async (targetId: string) => {
        try {
            const res = await api.post(`/api/users/unblock/${targetId}`);
            setBlockedList((prev) => prev.filter((u) => u._id !== targetId));
            if (user && Array.isArray(res.data?.blockedUsers)) {
                setAuthUser({ ...user, blockedUsers: res.data.blockedUsers });
            }
            toast.success('Đã bỏ chặn người dùng.');
        } catch {
            toast.error('Không thể bỏ chặn người dùng này.');
        }
    };

    const handleUnmuteUser = async (targetId: string) => {
        try {
            const res = await api.post(`/api/users/unmute/${targetId}`);
            setMutedList((prev) => prev.filter((u) => u._id !== targetId));
            if (user && Array.isArray(res.data?.mutedUsers)) {
                setAuthUser({ ...user, mutedUsers: res.data.mutedUsers });
            }
            toast.success('Đã mở tiếng người dùng.');
        } catch {
            toast.error('Không thể mở tiếng người dùng này.');
        }
    };

    const [showChangePassword, setShowChangePassword] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

    const handleChangePasswordSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setPasswordError(null);
        setPasswordSuccess(null);

        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordError('Vui lòng điền đầy đủ tất cả các trường.');
            return;
        }

        if (newPassword.length < 6) {
            setPasswordError('Mật khẩu mới phải có ít nhất 6 ký tự.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setPasswordError('Mật khẩu xác nhận không khớp.');
            return;
        }

        if (newPassword === currentPassword) {
            setPasswordError('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await api.patch('/api/users/change-password', {
                currentPassword,
                newPassword,
                confirmPassword,
            });

            if (res.data?.accessToken) {
                setAccessToken(res.data.accessToken);
            }

            setPasswordSuccess(res.data?.message || 'Đổi mật khẩu thành công!');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: unknown) {
            setPasswordError(getApiErrorMessage(err, 'Đổi mật khẩu thất bại. Vui lòng thử lại.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="settingPage">
            <div className="settingContainer">
                <div className="settingHeader">
                    <h2>Cài đặt</h2>
                    <p>Quản lý tùy chọn cá nhân và tài khoản của bạn</p>
                </div>

                <div className="settingSection">
                    <h3>Tài khoản</h3>
                    <div className="settingItem" onClick={() => navigate('/changeprofile')}>
                        <div className="itemInfo">
                            <span className="itemTitle">Chỉnh sửa hồ sơ</span>
                            <span className="itemDesc">Thay đổi avatar, tên hiển thị và tiểu sử</span>
                        </div>
                        <i className="fa-solid fa-chevron-right"></i>
                    </div>

                    <div className="settingItem" onClick={() => navigate(`/${user?.username || ''}`)}>
                        <div className="itemInfo">
                            <span className="itemTitle">Trang cá nhân</span>
                            <span className="itemDesc">Xem giao diện trang cá nhân của bạn</span>
                        </div>
                        <i className="fa-solid fa-chevron-right"></i>
                    </div>

                    {user?.role === 'admin' && (
                        <div className="settingItem" onClick={() => navigate('/admin')}>
                            <div className="itemInfo">
                                <span className="itemTitle">Bảng điều khiển Quản trị (Admin)</span>
                                <span className="itemDesc">Duyệt báo cáo vi phạm, cấp tích xanh và thống kê hệ thống</span>
                            </div>
                            <i className="fa-solid fa-shield-halved" style={{ color: '#eab308' }}></i>
                        </div>
                    )}

                    <div
                        className={`settingItem ${showChangePassword ? 'expanded' : ''}`}
                        onClick={() => {
                            setShowChangePassword(prev => !prev);
                            setPasswordError(null);
                            setPasswordSuccess(null);
                        }}
                    >
                        <div className="itemInfo">
                            <span className="itemTitle">Đổi mật khẩu</span>
                            <span className="itemDesc">Cập nhật mật khẩu và thu hồi phiên đăng nhập cũ</span>
                        </div>
                        <i className={`fa-solid ${showChangePassword ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
                    </div>

                    {showChangePassword && (
                        <form className="changePasswordForm" onSubmit={handleChangePasswordSubmit}>
                            <div className="passwordField">
                                <label htmlFor="current-password">Mật khẩu hiện tại</label>
                                <div className="passwordInputWrap">
                                    <input
                                        id="current-password"
                                        type={showCurrent ? 'text' : 'password'}
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="Nhập mật khẩu hiện tại"
                                        autoComplete="current-password"
                                    />
                                    <button
                                        type="button"
                                        className="eyeBtn"
                                        onClick={() => setShowCurrent(prev => !prev)}
                                        aria-label="Hiện/ẩn mật khẩu hiện tại"
                                    >
                                        <i className={`fa-regular ${showCurrent ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                    </button>
                                </div>
                            </div>

                            <div className="passwordField">
                                <label htmlFor="new-password">Mật khẩu mới</label>
                                <div className="passwordInputWrap">
                                    <input
                                        id="new-password"
                                        type={showNew ? 'text' : 'password'}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="Tối thiểu 6 ký tự"
                                        autoComplete="new-password"
                                    />
                                    <button
                                        type="button"
                                        className="eyeBtn"
                                        onClick={() => setShowNew(prev => !prev)}
                                        aria-label="Hiện/ẩn mật khẩu mới"
                                    >
                                        <i className={`fa-regular ${showNew ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                    </button>
                                </div>
                            </div>

                            <div className="passwordField">
                                <label htmlFor="confirm-new-password">Xác nhận mật khẩu mới</label>
                                <div className="passwordInputWrap">
                                    <input
                                        id="confirm-new-password"
                                        type={showConfirm ? 'text' : 'password'}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="Nhập lại mật khẩu mới"
                                        autoComplete="new-password"
                                    />
                                    <button
                                        type="button"
                                        className="eyeBtn"
                                        onClick={() => setShowConfirm(prev => !prev)}
                                        aria-label="Hiện/ẩn xác nhận mật khẩu"
                                    >
                                        <i className={`fa-regular ${showConfirm ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                    </button>
                                </div>
                            </div>

                            {passwordError && (
                                <div className="passwordFeedback error">
                                    <i className="fa-solid fa-circle-exclamation"></i>
                                    <span>{passwordError}</span>
                                </div>
                            )}

                            {passwordSuccess && (
                                <div className="passwordFeedback success">
                                    <i className="fa-solid fa-circle-check"></i>
                                    <span>{passwordSuccess}</span>
                                </div>
                            )}

                            <div className="passwordFormActions">
                                <button
                                    type="button"
                                    className="cancelPasswordBtn"
                                    onClick={() => {
                                        setShowChangePassword(false);
                                        setPasswordError(null);
                                        setPasswordSuccess(null);
                                    }}
                                >
                                    Đóng
                                </button>
                                <button
                                    type="submit"
                                    className="savePasswordBtn"
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                <div className="settingSection">
                    <h3>An toàn &amp; Quyền riêng tư</h3>
                    <div
                        className={`settingItem ${showSafetyPanel ? 'expanded' : ''}`}
                        onClick={() => setShowSafetyPanel((prev) => !prev)}
                    >
                        <div className="itemInfo">
                            <span className="itemTitle">Danh sách đã chặn &amp; đã tắt tiếng</span>
                            <span className="itemDesc">Quản lý các tài khoản bạn đã chặn hoặc ẩn bài viết</span>
                        </div>
                        <i className={`fa-solid ${showSafetyPanel ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
                    </div>

                    {showSafetyPanel && (
                        <div className="safetyPanelBox">
                            {isLoadingSafety ? (
                                <p className="safetyEmptyText">Đang tải danh sách...</p>
                            ) : (
                                <>
                                    <div className="safetyGroup">
                                        <h4>Đã chặn ({blockedList.length})</h4>
                                        {blockedList.length === 0 ? (
                                            <p className="safetyEmptyText">Bạn chưa chặn tài khoản nào.</p>
                                        ) : (
                                            blockedList.map((member) => (
                                                <div className="safetyUserRow" key={`blk-${member._id}`}>
                                                    <div className="safetyIdentity">
                                                        <img src={member.avatar || images.avatar} alt={member.fullname} />
                                                        <div>
                                                            <strong>{member.fullname}</strong>
                                                            <span>@{member.username}</span>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="safetyReleaseBtn"
                                                        onClick={() => void handleUnblockUser(member._id)}
                                                    >
                                                        Bỏ chặn
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    <div className="safetyGroup">
                                        <h4>Đã tắt tiếng ({mutedList.length})</h4>
                                        {mutedList.length === 0 ? (
                                            <p className="safetyEmptyText">Bạn chưa tắt tiếng tài khoản nào.</p>
                                        ) : (
                                            mutedList.map((member) => (
                                                <div className="safetyUserRow" key={`mut-${member._id}`}>
                                                    <div className="safetyIdentity">
                                                        <img src={member.avatar || images.avatar} alt={member.fullname} />
                                                        <div>
                                                            <strong>{member.fullname}</strong>
                                                            <span>@{member.username}</span>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="safetyReleaseBtn"
                                                        onClick={() => void handleUnmuteUser(member._id)}
                                                    >
                                                        Mở tiếng
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="settingSection">
                    <h3>Tùy chọn ứng dụng</h3>
                    <div className="settingItem" onClick={handleToggleSound}>
                        <div className="itemInfo">
                            <span className="itemTitle">Âm thanh thông báo &amp; tin nhắn</span>
                            <span className="itemDesc">
                                {soundEnabled
                                    ? 'Đang bật — phát tiếng ting khi có tin nhắn hoặc thông báo mới'
                                    : 'Đang tắt — nhận thông báo im lặng'}
                            </span>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={soundEnabled}
                            className={`settingToggleSwitch ${soundEnabled ? 'isOn' : ''}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSound();
                            }}
                        >
                            <span className="toggleKnob" />
                        </button>
                    </div>
                    <div className="settingItem">
                        <div className="itemInfo">
                            <span className="itemTitle">Giao diện (Chủ đề)</span>
                            <span className="itemDesc">Dark &amp; Gold (Mặc định)</span>
                        </div>
                        <span className="settingBadge">Dark</span>
                    </div>
                </div>

                <button
                    className="logoutButton"
                    onClick={logout}
                >
                    <i className="fa-solid fa-arrow-right-from-bracket"></i>
                    Đăng xuất
                </button>
            </div>
        </div>
    );
};

export default Setting;
