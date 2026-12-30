import { lazy, Suspense, useEffect } from 'react';
import { useLocation, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Header from './components/Header/Header';
import ToastContainer from './components/Toast/ToastContainer';
import MobileBottomNav from './components/MobileBottomNav/MobileBottomNav';
import GlobalCallOverlay from './components/GlobalCallOverlay/GlobalCallOverlay';
import NotFoundState from './components/NotFoundState/NotFoundState';
import { WebRTCProvider } from './contexts/WebRTCContext';
import { useNotificationStore } from './stores/notificationStore';
import { useMessageStore } from './stores/messageStore';
import './styles/global.scss';
import '@fontsource/montserrat/index.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

// Route-level code splitting (Task 4.1)
const Home = lazy(() => import('./pages/HomePage/Home'));
const Login = lazy(() => import('./pages/LoginPage/Login'));
const Register = lazy(() => import('./pages/RegisterPage/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPasswordPage/ForgotPassword'));
const Message = lazy(() => import('./pages/MessagePage/Message'));
const Profile = lazy(() => import('./pages/ProfilePage/Profile'));
const Setting = lazy(() => import('./pages/SettingPage/Setting'));
const ChangeProfile = lazy(() => import('./pages/ChangeProfilePage/Changeprofile'));
const Search = lazy(() => import('./pages/SearchPage/Search'));
const PostDetailPage = lazy(() => import('./pages/PostDetailPage/PostDetailPage'));
const HashtagPage = lazy(() => import('./pages/HashtagPage/HashtagPage'));
const Admin = lazy(() => import('./pages/AdminPage/Admin'));

const PageLoader = () => (
  <div
    style={{
      minHeight: '60vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#eab308',
      fontSize: '0.95rem',
      fontWeight: 600,
    }}
  >
    Đang tải...
  </div>
);

function App() {
  const location = useLocation();
  const hideHeaderRoutes = ['/login', '/register', '/forgot-password'];
  const shouldHideHeader = hideHeaderRoutes.includes(location.pathname);

  const unreadNotifCount = useNotificationStore((state) => state.unreadCount);
  const unreadCountByFriendId = useMessageStore((state) => state.unreadCountByFriendId);
  const conversations = useMessageStore((state) => state.conversations);

  // Dynamic browser tab title with live unread badge count (Direct + Group + Notifications)
  useEffect(() => {
    const unreadDirect = Object.values(unreadCountByFriendId).reduce((sum, n) => sum + (n || 0), 0);
    const unreadGroups = conversations
      .filter((c) => c.type === 'group')
      .reduce((sum, c) => sum + (c.unreadCount || 0), 0);
    const totalUnread = unreadNotifCount + unreadDirect + unreadGroups;
    const prefix = totalUnread > 0 ? `(${totalUnread > 99 ? '99+' : totalUnread}) ` : '';
    document.title = `${prefix}BChat - E-Community`;
  }, [unreadNotifCount, unreadCountByFriendId, conversations]);

  return (
    <WebRTCProvider>
      {!shouldHideHeader && <Header />}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />

          {/* Protected routes  */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Home />
              </ProtectedRoute>
            }
          />
          <Route
            path="/post/:postId"
            element={
              <ProtectedRoute>
                <PostDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/search"
            element={
              <ProtectedRoute>
                <Search />
              </ProtectedRoute>
            }
          />
          <Route
            path="/message/:userId"
            element={
              <ProtectedRoute>
                <Message />
              </ProtectedRoute>
            }
          />
          <Route
            path="/message"
            element={
              <ProtectedRoute>
                <Message />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hashtag/:tag"
            element={
              <ProtectedRoute>
                <HashtagPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <Admin />
              </ProtectedRoute>
            }
          />
          <Route
            path="/setting"
            element={
              <ProtectedRoute>
                <Setting />
              </ProtectedRoute>
            }
          />
          <Route
            path="/changeprofile"
            element={
              <ProtectedRoute>
                <ChangeProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/:username"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <ProtectedRoute>
                <NotFoundState type="page" />
              </ProtectedRoute>
            }
          />
        </Routes>
      </Suspense>
      {!shouldHideHeader && <MobileBottomNav />}
      {!shouldHideHeader && <GlobalCallOverlay />}
      <ToastContainer />
    </WebRTCProvider>
  );
}

export default App;
