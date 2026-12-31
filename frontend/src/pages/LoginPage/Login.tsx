import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import images from '../../assets/images/index';
import { setAccessToken } from '../../api/axios';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import GoogleLoginButton, {
  GoogleDefaultInfo,
} from '../../components/GoogleAuth/GoogleLoginButton';
import GoogleCompleteModal from '../../components/GoogleAuth/GoogleCompleteModal';
import { getApiErrorData, getApiErrorMessage } from '../../utils/errorUtils';
import './login.scss';

interface LoginResponse {
  accessToken?: string;
  refreshToken?: string;
  requireTwoFactor?: boolean;
  twoFactorToken?: string;
  message?: string;
}

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorToken, setTwoFactorToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // State cho quy trình Hoàn tất thông tin Google (TH2)
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [googleSetupData, setGoogleSetupData] = useState<{
    googleSetupToken: string;
    defaultInfo: GoogleDefaultInfo;
  } | null>(null);

  const { markLoggedIn } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim() || !password) {
      setError('Vui lòng nhập tên đăng nhập hoặc email và mật khẩu');
      return;
    }

    setError(null);
    setUnverifiedEmail(null);
    setLoading(true);

    try {
      if (twoFactorToken) {
        if (!twoFactorCode.trim()) {
          setError('Vui lòng nhập mã xác thực 2 lớp (6 chữ số hoặc mã khôi phục)');
          setLoading(false);
          return;
        }
        const res = await api.post<LoginResponse>('/api/users/login/2fa', {
          twoFactorToken,
          code: twoFactorCode.trim(),
        });
        if (res.data.accessToken) {
          localStorage.removeItem('refreshToken');
          setAccessToken(res.data.accessToken);
          markLoggedIn();
          navigate('/');
        }
        return;
      }

      const res = await api.post<LoginResponse>('/api/users/login', {
        username: username.trim(),
        password,
      });

      if (res.data.requireTwoFactor && res.data.twoFactorToken) {
        setTwoFactorToken(res.data.twoFactorToken);
        setTwoFactorCode('');
        return;
      }

      // Token refresh đã được lưu tự động trong httpOnly cookie an toàn
      if (res.data.accessToken) {
        localStorage.removeItem('refreshToken');
        setAccessToken(res.data.accessToken);
        markLoggedIn();
        navigate('/');
      }
    } catch (err: unknown) {
      const errData = getApiErrorData(err);
      if (errData?.requireEmailVerification) {
        setUnverifiedEmail(errData.email || username.trim());
      }
      setError(getApiErrorMessage(err, 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="authPage">
      <div className="authContainer">
        {/* Left Side: Brand Hero */}
        <div className="authHero">
          <div className="heroOverlay"></div>
          <div className="heroContent">
            <div className="brandHeader">
              <img src={images.logo} alt="BChat Logo" className="brandLogo" />
              <span className="brandName">BChat</span>
            </div>
            <h1 className="heroTitle">
              Kết nối cộng đồng,
              <br />
              <span className="highlightText">chia sẻ khoảnh khắc.</span>
            </h1>
            <p className="heroSubtitle">
              Nền tảng trò chuyện và chia sẻ trực tuyến dành riêng cho bạn. Kết nối bạn bè mọi lúc,
              mọi nơi.
            </p>

            <div className="featureCards">
              <div className="featureItem">
                <div className="featureIcon">💬</div>
                <div>
                  <h4>Trò chuyện thời gian thực</h4>
                  <p>Nhắn tin nhanh chóng, mượt mà với bạn bè & nhóm</p>
                </div>
              </div>
              <div className="featureItem">
                <div className="featureIcon">📹</div>
                <div>
                  <h4>Cuộc gọi Video HD</h4>
                  <p>Trải nghiệm gọi thoại và video sắc nét, ổn định</p>
                </div>
              </div>
              <div className="featureItem">
                <div className="featureIcon">🔒</div>
                <div>
                  <h4>Bảo mật thông tin</h4>
                  <p>Quyền riêng tư của bạn luôn được ưu tiên hàng đầu</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Form Card */}
        <div className="authFormWrapper">
          <div className="authCard">
            <div className="cardHeader">
              <div className="mobileBrand">
                <img src={images.logo} alt="BChat Logo" className="mobileLogo" />
                <span className="mobileBrandName">BChat</span>
              </div>
              <h2 className="welcomeTitle">Chào mừng trở lại!</h2>
              <p className="welcomeSubtitle">Đăng nhập vào tài khoản của bạn để tiếp tục</p>
            </div>

            <form onSubmit={handleLogin} className="authForm">
              {twoFactorToken ? (
                <div className="inputGroup">
                  <label htmlFor="twoFactorCode">
                    Mã xác thực 2 lớp (Authenticator / Backup code)
                  </label>
                  <div className="inputWrapper">
                    <input
                      type="text"
                      id="twoFactorCode"
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value)}
                      placeholder="Nhập mã 6 số hoặc mã khôi phục XXXX-XXXX"
                      autoFocus
                    />
                  </div>
                  <div className="forgotPasswordRow">
                    <span
                      className="forgotPassword"
                      onClick={() => {
                        setTwoFactorToken(null);
                        setTwoFactorCode('');
                        setError(null);
                      }}
                    >
                      ← Quay lại đăng nhập
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="inputGroup">
                    <label htmlFor="username">Tên đăng nhập hoặc Email</label>
                    <div className="inputWrapper">
                      <svg
                        className="inputIcon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                      </svg>
                      <input
                        type="text"
                        id="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Nhập tên đăng nhập hoặc email"
                        autoComplete="username"
                      />
                    </div>
                  </div>

                  <div className="inputGroup">
                    <label htmlFor="password">Mật khẩu</label>
                    <div className="inputWrapper">
                      <svg
                        className="inputIcon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                      </svg>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu"
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="togglePasswordBtn"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex={-1}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showPassword ? (
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                            <line x1="1" y1="1" x2="23" y2="23"></line>
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                            <circle cx="12" cy="12" r="3"></circle>
                          </svg>
                        )}
                      </button>
                    </div>
                    <div className="forgotPasswordRow">
                      <span className="forgotPassword" onClick={() => navigate('/forgot-password')}>
                        Quên mật khẩu?
                      </span>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="errorMessage">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="8" x2="12" y2="12"></line>
                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                  </svg>
                  <span>{error}</span>
                </div>
              )}

              {unverifiedEmail && (
                <div className="activateAccountPrompt">
                  <span>Tài khoản chưa kích hoạt email.</span>
                  <button
                    type="button"
                    className="activateBtn"
                    onClick={() =>
                      navigate('/register', {
                        state: { email: unverifiedEmail, step: 'VERIFY_OTP' },
                      })
                    }
                  >
                    Kích hoạt ngay
                  </button>
                </div>
              )}

              <button type="submit" className="submitButton" disabled={loading}>
                {loading ? <span className="loadingSpinner"></span> : 'Đăng nhập'}
              </button>
            </form>

            {/* Phân cách hoặc đăng nhập bằng mạng xã hội */}
            <div className="authDivider">
              <span>hoặc</span>
            </div>

            {/* Nút Đăng nhập nhanh bằng Google */}
            <GoogleLoginButton
              buttonText="Đăng nhập với Google"
              onNewUser={(data) => {
                setGoogleSetupData(data);
                setIsCompleteModalOpen(true);
              }}
              onError={(err) => setError(err)}
            />

            <div className="switchPrompt">
              Chưa có tài khoản?{' '}
              <span className="switchLink" onClick={() => navigate('/register')}>
                Tạo tài khoản ngay
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Hoàn tất thông tin cho người dùng mới (TH2) */}
      {googleSetupData && (
        <GoogleCompleteModal
          isOpen={isCompleteModalOpen}
          onClose={() => setIsCompleteModalOpen(false)}
          googleSetupToken={googleSetupData.googleSetupToken}
          defaultInfo={googleSetupData.defaultInfo}
        />
      )}
    </div>
  );
};

export default Login;
