import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useMessageStore } from '../../stores/messageStore';
import { useUIStore } from '../../stores/uiStore';
import './MobileBottomNav.scss';

const MobileBottomNav: React.FC = () => {
  const { user, isLoggedIn } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const unreadCountByFriendId = useMessageStore((state) => state.unreadCountByFriendId);
  const conversations = useMessageStore((state) => state.conversations);
  const selectedFriendId = useMessageStore((state) => state.selectedFriendId);
  const selectedGroupId = useMessageStore((state) => state.selectedGroupId);
  const setCreatePostModalOpen = useUIStore((state) => state.setCreatePostModalOpen);

  if (!isLoggedIn || !user) return null;

  // Hide inside an active 1-on-1 or group chat conversation so it never covers the message input bar
  const isInDirectChat =
    /^\/message\/[^/]+/.test(location.pathname) ||
    (location.pathname === '/message' && Boolean(selectedFriendId));
  const isInGroupChat = location.pathname === '/message' && Boolean(selectedGroupId);
  if (isInDirectChat || isInGroupChat) {
    return null;
  }

  const hasUnreadDirect = Object.values(unreadCountByFriendId).some((count) => count > 0);
  const hasUnreadGroup = conversations.some((c) => c.type === 'group' && (c.unreadCount || 0) > 0);
  const hasUnreadMessages = hasUnreadDirect || hasUnreadGroup;

  const handleQuickCreatePost = () => {
    if (location.pathname !== '/') {
      navigate('/');
    }
    setCreatePostModalOpen(true);
  };

  return (
    <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
      <NavLink
        to="/"
        end
        className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        aria-label="Trang chủ"
      >
        <i className="fa-solid fa-house"></i>
        <span>Trang chủ</span>
      </NavLink>

      <NavLink
        to="/search"
        className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        aria-label="Tìm kiếm"
      >
        <i className="fa-solid fa-magnifying-glass"></i>
        <span>Tìm kiếm</span>
      </NavLink>

      <button
        type="button"
        className="mobile-nav-item create-post-fab"
        onClick={handleQuickCreatePost}
        aria-label="Tạo bài viết mới"
      >
        <span className="fab-circle">
          <i className="fa-solid fa-plus"></i>
        </span>
      </button>

      <NavLink
        to="/message"
        className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        aria-label="Tin nhắn"
      >
        <span className="icon-badge-wrap">
          <i className="fa-solid fa-message"></i>
          {hasUnreadMessages && <span className="mobile-unread-dot"></span>}
        </span>
        <span>Tin nhắn</span>
      </NavLink>

      <NavLink
        to={`/${user.username}`}
        className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        aria-label="Trang cá nhân"
      >
        <i className="fa-solid fa-user"></i>
        <span>Hồ sơ</span>
      </NavLink>
    </nav>
  );
};

export default MobileBottomNav;
