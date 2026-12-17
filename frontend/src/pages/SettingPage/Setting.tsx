import { useState, FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import api, { setAccessToken } from '../../api/axios';
import './setting.scss';

const Setting = () => {
    const { logout, user } = useAuth();
    const navigate = useNavigate();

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
        } catch (err: any) {
            setPasswordError(err?.response?.data?.error || 'Đổi mật khẩu thất bại. Vui lòng thử lại.');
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
                    <h3>Tùy chọn ứng dụng</h3>
                    <div className="settingItem">
                        <div className="itemInfo">
                            <span className="itemTitle">Giao diện (Chủ đề)</span>
                            <span className="itemDesc">Chế độ tối (Mặc định)</span>
                        </div>
                    </div>
                    <div className="settingItem">
                        <div className="itemInfo">
                            <span className="itemTitle">Thông báo</span>
                            <span className="itemDesc">Thông báo thời gian thực trong trang</span>
                        </div>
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
