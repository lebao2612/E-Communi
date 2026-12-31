import { useState, FormEvent } from 'react';
import api from '../../api/axios';
import images from '../../assets/images';
import { User } from '../../types/user';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

interface FollowRequestItem {
  _id: string;
  username: string;
  fullname: string;
  avatar?: string;
}

interface PrivacySecurityPanelsProps {
  user: User | null | undefined;
  onUpdateAuthUser: (next: User) => void;
  onAccountDeleted: () => void | Promise<void>;
}

const PrivacySecurityPanels = ({
  user,
  onUpdateAuthUser,
  onAccountDeleted,
}: PrivacySecurityPanelsProps) => {
  const isPrivate = Boolean(user?.isPrivateAccount);
  const twoFactorEnabled = Boolean(user?.twoFactorEnabled);

  // C3.1 Private Account & Follow Requests
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [requests, setRequests] = useState<FollowRequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // C3.2 2FA TOTP
  const [show2faPanel, setShow2faPanel] = useState(false);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [setupUri, setSetupUri] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);

  // C3.3 Self Delete Account
  const [showDeletePanel, setShowDeletePanel] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const handleTogglePrivate = async () => {
    if (!user || privacyBusy) return;
    const nextPrivate = !isPrivate;
    setPrivacyBusy(true);
    try {
      const res = await api.patch('/api/users/privacy', { isPrivateAccount: nextPrivate });
      onUpdateAuthUser({ ...user, isPrivateAccount: nextPrivate });
      toast.success(
        res.data?.message ||
          (nextPrivate ? 'Đã bật tài khoản riêng tư.' : 'Đã chuyển sang tài khoản công khai.')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật chế độ riêng tư.'));
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleToggleRequests = async () => {
    const next = !showRequests;
    setShowRequests(next);
    if (!next) return;
    setLoadingRequests(true);
    try {
      const res = await api.get('/api/users/follow-requests');
      setRequests(Array.isArray(res.data?.requests) ? res.data.requests : []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải yêu cầu theo dõi.'));
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleRespondRequest = async (requesterId: string, action: 'accept' | 'reject') => {
    try {
      const res = await api.post(`/api/users/follow-requests/${requesterId}/${action}`);
      setRequests((prev) => prev.filter((r) => r._id !== requesterId));
      toast.success(
        res.data?.message ||
          (action === 'accept' ? 'Đã chấp nhận yêu cầu theo dõi.' : 'Đã từ chối yêu cầu theo dõi.')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xử lý yêu cầu theo dõi.'));
    }
  };

  const handleStart2faSetup = async () => {
    setTwoFactorBusy(true);
    try {
      const res = await api.post('/api/users/2fa/setup');
      setSetupSecret(res.data?.secret || null);
      setSetupUri(res.data?.otpauthUrl || null);
      setBackupCodes([]);
      toast.info('Hãy thêm khóa bí mật vào Google Authenticator / Authy rồi nhập mã 6 số.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể khởi tạo 2FA.'));
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleVerifyEnable2fa = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !verifyCode.trim() || twoFactorBusy) return;
    setTwoFactorBusy(true);
    try {
      const res = await api.post('/api/users/2fa/verify-enable', { code: verifyCode.trim() });
      onUpdateAuthUser({ ...user, twoFactorEnabled: true });
      setBackupCodes(Array.isArray(res.data?.backupCodes) ? res.data.backupCodes : []);
      setSetupSecret(null);
      setSetupUri(null);
      setVerifyCode('');
      toast.success('Đã bật xác thực 2 lớp (2FA) thành công!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Mã xác thực 6 số không đúng.'));
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2fa = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || twoFactorBusy) return;
    setTwoFactorBusy(true);
    try {
      await api.post('/api/users/2fa/disable', {
        password: disablePassword,
        code: disableCode.trim(),
      });
      onUpdateAuthUser({ ...user, twoFactorEnabled: false });
      setDisablePassword('');
      setDisableCode('');
      setBackupCodes([]);
      toast.success('Đã tắt xác thực 2 lớp (2FA).');
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, 'Không thể tắt 2FA. Kiểm tra lại mật khẩu hoặc mã 6 số.')
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteBusy) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'XOA TAI KHOAN') {
      toast.warning('Vui lòng nhập chính xác "XOA TAI KHOAN" để xác nhận.');
      return;
    }
    setDeleteBusy(true);
    try {
      await api.delete('/api/users/me', {
        data: {
          password: deletePassword,
          confirmText: deleteConfirmText.trim(),
        },
      });
      toast.success('Tài khoản của bạn đã được xóa vĩnh viễn.');
      await onAccountDeleted();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa tài khoản. Kiểm tra lại mật khẩu.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      {/* C3.1: Private Account Toggle */}
      <div className="settingItem" onClick={() => void handleTogglePrivate()}>
        <div className="itemInfo">
          <span className="itemTitle">Tài khoản riêng tư</span>
          <span className="itemDesc">
            {isPrivate
              ? 'Đang bật — chỉ người theo dõi được duyệt mới xem được bài viết và tin 24h'
              : 'Đang tắt — mọi người có thể theo dõi và xem bài viết công khai'}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isPrivate}
          aria-label="Tài khoản riêng tư"
          disabled={privacyBusy}
          className={`settingToggleSwitch ${isPrivate ? 'isOn' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            void handleTogglePrivate();
          }}
        >
          <span className="toggleKnob" />
        </button>
      </div>

      {/* C3.1: Pending Follow Requests */}
      <div
        className={`settingItem ${showRequests ? 'expanded' : ''}`}
        onClick={() => void handleToggleRequests()}
      >
        <div className="itemInfo">
          <span className="itemTitle">Yêu cầu theo dõi đang chờ</span>
          <span className="itemDesc">Phê duyệt hoặc từ chối người muốn theo dõi bạn</span>
        </div>
        <i className={`fa-solid ${showRequests ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
      </div>

      {showRequests && (
        <div className="safetyPanelBox">
          {loadingRequests ? (
            <p className="safetyEmptyText">Đang tải yêu cầu theo dõi...</p>
          ) : requests.length === 0 ? (
            <p className="safetyEmptyText">Không có yêu cầu theo dõi nào đang chờ duyệt.</p>
          ) : (
            requests.map((reqUser) => (
              <div className="safetyUserRow" key={`freq-${reqUser._id}`}>
                <div className="safetyIdentity">
                  <img src={reqUser.avatar || images.avatar} alt={reqUser.fullname} />
                  <div>
                    <strong>{reqUser.fullname}</strong>
                    <span>@{reqUser.username}</span>
                  </div>
                </div>
                <div className="followRequestActions">
                  <button
                    type="button"
                    className="safetyReleaseBtn"
                    onClick={() => void handleRespondRequest(reqUser._id, 'accept')}
                  >
                    Chấp nhận
                  </button>
                  <button
                    type="button"
                    className="sessionRevokeBtn muted"
                    onClick={() => void handleRespondRequest(reqUser._id, 'reject')}
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* C3.2: 2FA TOTP Authenticator */}
      <div
        className={`settingItem ${show2faPanel ? 'expanded' : ''}`}
        onClick={() => setShow2faPanel((prev) => !prev)}
      >
        <div className="itemInfo">
          <span className="itemTitle">Xác thực 2 lớp (2FA Authenticator)</span>
          <span className="itemDesc">
            {twoFactorEnabled
              ? 'Đang bật — bảo vệ tài khoản bằng mã 6 số Google Authenticator / Authy'
              : 'Thêm lớp bảo vệ thứ 2 khi đăng nhập bằng mật khẩu'}
          </span>
        </div>
        <span className="settingBadge">{twoFactorEnabled ? 'Đang bật' : 'Chưa bật'}</span>
      </div>

      {show2faPanel && (
        <div className="sessionsPanelBox twoFactorPanelBox">
          {!twoFactorEnabled ? (
            !setupSecret ? (
              <div className="twoFactorIntro">
                <p className="safetyEmptyText">
                  Sử dụng Google Authenticator, Authy hoặc Microsoft Authenticator để tạo mã 6 chữ
                  số mỗi khi đăng nhập.
                </p>
                <button
                  type="button"
                  className="savePasswordBtn"
                  disabled={twoFactorBusy}
                  onClick={() => void handleStart2faSetup()}
                >
                  {twoFactorBusy ? 'Đang tạo khóa...' : 'Thiết lập 2FA ngay'}
                </button>
              </div>
            ) : (
              <form className="changePasswordForm" onSubmit={handleVerifyEnable2fa}>
                <div className="twoFactorSecretBox">
                  <span>Khóa bí mật (nhập thủ công vào ứng dụng Authenticator):</span>
                  <code>{setupSecret}</code>
                  <div className="twoFactorSecretActions">
                    <button
                      type="button"
                      className="safetyReleaseBtn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(setupSecret);
                        toast.success('Đã sao chép khóa bí mật 2FA.');
                      }}
                    >
                      Sao chép khóa
                    </button>
                    {setupUri && (
                      <a href={setupUri} className="safetyReleaseBtn">
                        Mở app Authenticator
                      </a>
                    )}
                  </div>
                </div>
                <div className="passwordField">
                  <label htmlFor="totp-verify-code">Nhập mã 6 chữ số từ ứng dụng</label>
                  <div className="passwordInputWrap">
                    <input
                      id="totp-verify-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="VD: 123456"
                    />
                  </div>
                </div>
                <div className="passwordFormActions">
                  <button
                    type="button"
                    className="cancelPasswordBtn"
                    onClick={() => {
                      setSetupSecret(null);
                      setSetupUri(null);
                    }}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="savePasswordBtn" disabled={twoFactorBusy}>
                    {twoFactorBusy ? 'Đang xác minh...' : 'Kích hoạt 2FA'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="twoFactorEnabledBox">
              {backupCodes.length > 0 && (
                <div className="backupCodesBox">
                  <strong>Bộ mã khôi phục dự phòng (lưu lại ngay — chỉ hiển thị 1 lần):</strong>
                  <div className="backupCodesGrid">
                    {backupCodes.map((code) => (
                      <code key={code}>{code}</code>
                    ))}
                  </div>
                </div>
              )}
              <form className="changePasswordForm" onSubmit={handleDisable2fa}>
                <p className="safetyEmptyText">
                  Nhập mật khẩu hiện tại (hoặc mã 2FA 6 số) nếu bạn muốn tắt xác thực 2 lớp:
                </p>
                <div className="passwordField">
                  <label htmlFor="disable-2fa-pwd">Mật khẩu hiện tại</label>
                  <div className="passwordInputWrap">
                    <input
                      id="disable-2fa-pwd"
                      type="password"
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                      placeholder="Nhập mật khẩu (tùy chọn nếu nhập mã 6 số)"
                    />
                  </div>
                </div>
                <div className="passwordField">
                  <label htmlFor="disable-2fa-code">Hoặc mã 2FA 6 số</label>
                  <div className="passwordInputWrap">
                    <input
                      id="disable-2fa-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={disableCode}
                      onChange={(e) =>
                        setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="123456"
                    />
                  </div>
                </div>
                <div className="passwordFormActions">
                  <button type="submit" className="revokeAllOthersBtn" disabled={twoFactorBusy}>
                    {twoFactorBusy ? 'Đang tắt...' : 'Tắt xác thực 2 lớp'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* C3.3: Self Delete Account Danger Zone */}
      <div
        className={`settingItem ${showDeletePanel ? 'expanded' : ''}`}
        onClick={() => setShowDeletePanel((prev) => !prev)}
      >
        <div className="itemInfo">
          <span className="itemTitle" style={{ color: '#fda4af' }}>
            Xóa tài khoản vĩnh viễn
          </span>
          <span className="itemDesc">
            Xóa toàn bộ bài viết, tin 24h, phiên đăng nhập và tệp đính kèm của bạn
          </span>
        </div>
        <i className={`fa-solid ${showDeletePanel ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
      </div>

      {showDeletePanel && (
        <form className="changePasswordForm dangerDeleteForm" onSubmit={handleDeleteAccount}>
          <p className="safetyEmptyText">
            Hành động này <strong>không thể hoàn tác</strong>. Toàn bộ bài viết, bình luận, tin 24h
            và ảnh trên Cloudinary của bạn sẽ bị xóa vĩnh viễn.
          </p>
          <div className="passwordField">
            <label htmlFor="delete-acc-password">Mật khẩu hiện tại</label>
            <div className="passwordInputWrap">
              <input
                id="delete-acc-password"
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Nhập mật khẩu (bỏ trống nếu tài khoản Google)"
              />
            </div>
          </div>
          <div className="passwordField">
            <label htmlFor="delete-acc-confirm">
              Nhập chính xác <code>XOA TAI KHOAN</code> để xác nhận
            </label>
            <div className="passwordInputWrap">
              <input
                id="delete-acc-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="XOA TAI KHOAN"
              />
            </div>
          </div>
          <div className="passwordFormActions">
            <button
              type="button"
              className="cancelPasswordBtn"
              onClick={() => setShowDeletePanel(false)}
            >
              Hủy
            </button>
            <button type="submit" className="revokeAllOthersBtn" disabled={deleteBusy}>
              {deleteBusy ? 'Đang xóa...' : 'Xác nhận xóa tài khoản'}
            </button>
          </div>
        </form>
      )}
    </>
  );
};

export default PrivacySecurityPanels;
