import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import images from '../../assets/images/index';
import { useNotificationStore } from '../../stores/notificationStore';
import { formatTimeAgo } from '../../utils/dateUtils';
import { AppNotification, NotificationFilter } from '../../types/notification';

const formatGroupedSenders = (notif: AppNotification): React.ReactNode => {
  const senders =
    notif.groupSenders && notif.groupSenders.length > 0 ? notif.groupSenders : [notif.sender];
  const count = Math.max(notif.groupCount || 1, senders.length);
  const firstName = senders[0]?.fullname || senders[0]?.username || 'Một người dùng';
  if (count <= 1) return <strong>{firstName}</strong>;
  if (count === 2) {
    const secondName = senders[1]?.fullname || senders[1]?.username || 'người khác';
    return (
      <>
        <strong>{firstName}</strong> và <strong>{secondName}</strong>
      </>
    );
  }
  const secondName = senders[1]?.fullname || senders[1]?.username;
  if (secondName) {
    return (
      <>
        <strong>{firstName}</strong>, <strong>{secondName}</strong> và{' '}
        <strong>{count - 2} người khác</strong>
      </>
    );
  }
  return (
    <>
      <strong>{firstName}</strong> và <strong>{count - 1} người khác</strong>
    </>
  );
};

const getNotifIcon = (notif: AppNotification) => {
  switch (notif.type) {
    case 'like':
      return <i className="fa-solid fa-heart icon-like"></i>;
    case 'comment':
    case 'reply_comment':
      return <i className="fa-solid fa-comment icon-comment"></i>;
    case 'follow':
    case 'follow_request':
    case 'follow_accepted':
      return <i className="fa-solid fa-user-plus icon-follow"></i>;
    case 'repost':
      return <i className="fa-solid fa-retweet icon-follow"></i>;
    case 'mention':
    case 'group_mention':
      return <i className="fa-solid fa-at icon-comment"></i>;
    case 'group_added':
      return <i className="fa-solid fa-users icon-follow"></i>;
    case 'missed_call':
      return <i className="fa-solid fa-phone-slash icon-like"></i>;
    case 'story_react':
      return notif.reactionEmoji ? (
        <span className="notif-emoji-badge" aria-hidden="true">
          {notif.reactionEmoji}
        </span>
      ) : (
        <i className="fa-solid fa-heart icon-like"></i>
      );
    default:
      return <i className="fa-solid fa-bell icon-default"></i>;
  }
};

const getNotifText = (notif: AppNotification) => {
  const actor = formatGroupedSenders(notif);
  const groupName =
    notif.conversation && typeof notif.conversation === 'object' ? notif.conversation.name : '';

  switch (notif.type) {
    case 'like':
      return <>{actor} đã thích bài viết của bạn.</>;
    case 'comment':
      return <>{actor} đã bình luận về bài viết của bạn.</>;
    case 'reply_comment':
      return <>{actor} đã trả lời bình luận của bạn.</>;
    case 'follow':
      return <>{actor} đã bắt đầu theo dõi bạn.</>;
    case 'follow_request':
      return <>{actor} đã gửi yêu cầu theo dõi bạn.</>;
    case 'follow_accepted':
      return <>{actor} đã chấp nhận yêu cầu theo dõi của bạn.</>;
    case 'repost':
      return <>{actor} đã đăng lại bài viết của bạn.</>;
    case 'mention':
      return <>{actor} đã nhắc đến bạn trong một bài viết.</>;
    case 'group_added':
      return (
        <>
          {actor} đã thêm bạn vào nhóm {groupName ? <strong>{groupName}</strong> : 'trò chuyện mới'}
          .
        </>
      );
    case 'group_mention':
      return (
        <>
          {actor} đã nhắc đến bạn trong nhóm{' '}
          {groupName ? <strong>{groupName}</strong> : 'trò chuyện'}.
        </>
      );
    case 'missed_call':
      return <>{actor} đã gọi nhỡ cho bạn.</>;
    case 'story_react':
      return (
        <>
          {actor} đã thả cảm xúc {notif.reactionEmoji ? `${notif.reactionEmoji} ` : ''}vào tin 24h
          của bạn.
        </>
      );
    default:
      return <>{actor} đã tương tác với bạn.</>;
  }
};

const FILTER_TABS: Array<{ key: NotificationFilter; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'unread', label: 'Chưa đọc' },
  { key: 'mentions', label: 'Nhắc đến' },
];

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const notifications = useNotificationStore((state) => state.notifications);
  const unreadNotifCount = useNotificationStore((state) => state.unreadCount);
  const isNotifLoading = useNotificationStore((state) => state.isLoading);
  const activeFilter = useNotificationStore((state) => state.activeFilter);
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications);
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleNotif = () => {
    if (!isNotifOpen) {
      void fetchNotifications(activeFilter);
    }
    setIsNotifOpen((prev) => !prev);
  };

  const handleSelectFilter = (nextFilter: NotificationFilter) => {
    void fetchNotifications(nextFilter);
  };

  const handleNotificationClick = (notif: AppNotification) => {
    if (!notif.read) {
      void markAsRead(notif._id, notif.groupedIds);
    }
    setIsNotifOpen(false);

    if (notif.type === 'missed_call' && notif.sender?._id) {
      navigate(`/message/${notif.sender._id}`);
    } else if (notif.type === 'group_added' || notif.type === 'group_mention') {
      const convId =
        notif.conversation && typeof notif.conversation === 'object'
          ? notif.conversation._id
          : notif.conversation;
      navigate(convId ? `/message?group=${encodeURIComponent(convId)}` : '/message');
    } else if (notif.type === 'follow_request') {
      navigate('/setting');
    } else if (notif.type === 'story_react') {
      const storyParam = notif.story ? `?openStory=${encodeURIComponent(notif.story)}` : '';
      navigate(`/${storyParam}`);
    } else if (notif.type === 'follow' || notif.type === 'follow_accepted') {
      navigate(`/${notif.sender.username}`);
    } else if (notif.post) {
      const targetPostId = typeof notif.post === 'object' ? notif.post._id : notif.post;
      navigate(`/post/${targetPostId}`);
    }
  };

  return (
    <div className="notification-container" ref={notifRef}>
      <button
        type="button"
        className={`nav-icon notification-btn${isNotifOpen ? ' active' : ''}`}
        onClick={handleToggleNotif}
        title="Thông báo"
        aria-label="Thông báo"
      >
        <i className="fa-solid fa-bell"></i>
        {unreadNotifCount > 0 && (
          <span className="notification-badge">
            {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
          </span>
        )}
      </button>

      {isNotifOpen && (
        <div className="notification-dropdown">
          <div className="notif-header">
            <h3>Thông báo</h3>
            {unreadNotifCount > 0 && (
              <button type="button" className="mark-all-btn" onClick={() => void markAllAsRead()}>
                Đánh dấu tất cả đã đọc
              </button>
            )}
          </div>

          <div className="notif-filter-tabs">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`notif-filter-tab${activeFilter === tab.key ? ' active' : ''}`}
                onClick={() => handleSelectFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="notif-list">
            {isNotifLoading && <div className="notif-loading">Đang tải thông báo...</div>}

            {!isNotifLoading && notifications.length === 0 && (
              <div className="notif-empty">
                <i className="fa-regular fa-bell-slash"></i>
                <p>
                  {activeFilter === 'unread'
                    ? 'Không có thông báo chưa đọc'
                    : activeFilter === 'mentions'
                      ? 'Chưa có lượt nhắc đến nào'
                      : 'Bạn chưa có thông báo nào'}
                </p>
              </div>
            )}

            {!isNotifLoading &&
              notifications.map((n) => (
                <div
                  key={n._id}
                  className={`notif-item${!n.read ? ' unread' : ''}`}
                  onClick={() => handleNotificationClick(n)}
                >
                  <div className="notif-avatar-wrapper">
                    <img
                      src={n.sender?.avatar || images.avatar}
                      alt="avatar"
                      className="notif-avatar"
                    />
                    <span className="notif-type-badge">{getNotifIcon(n)}</span>
                  </div>

                  <div className="notif-content">
                    <p className="notif-text">{getNotifText(n)}</p>
                    <span className="notif-time">{formatTimeAgo(n.createdAt)}</span>
                  </div>

                  {!n.read && <span className="notif-unread-dot"></span>}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
