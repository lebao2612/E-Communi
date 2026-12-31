import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import { useNotificationStore } from '../notificationStore';

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('notificationStore — Phase 18 Smart Notifications (Task C1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().resetNotifications();
  });

  it('fetches notifications with grouped=true and active filter (mentions/unread)', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        notifications: [
          {
            _id: 'n-grp-1',
            recipient: 'u1',
            sender: {
              _id: 'u2',
              username: 'bob',
              fullname: 'Bob',
              email: 'bob@test.local',
              avatar: '',
              coverImage: '',
              bio: '',
              followers: [],
              following: [],
            },
            type: 'like',
            read: false,
            createdAt: '2026-12-31T08:00:00.000Z',
            groupCount: 3,
            groupedIds: ['n-grp-1', 'n-grp-2', 'n-grp-3'],
          },
        ],
        unreadCount: 3,
        page: 1,
        totalPages: 1,
      },
    });

    await useNotificationStore.getState().fetchNotifications('mentions');

    expect(api.get).toHaveBeenCalledWith('/api/notifications', {
      params: { page: 1, limit: 20, grouped: 'true', filter: 'mentions' },
    });
    expect(useNotificationStore.getState().activeFilter).toBe('mentions');
    expect(useNotificationStore.getState().notifications).toHaveLength(1);
    expect(useNotificationStore.getState().unreadCount).toBe(3);
  });

  it('marks grouped notifications as read in batch via groupedIds payload', async () => {
    useNotificationStore.setState({
      notifications: [
        {
          _id: 'n-grp-1',
          recipient: 'u1',
          sender: {
            _id: 'u2',
            username: 'bob',
            fullname: 'Bob',
            email: 'bob@test.local',
            avatar: '',
            coverImage: '',
            bio: '',
            followers: [],
            following: [],
            socialLinks: [],
            createdAt: '2026-12-31T00:00:00.000Z',
          },
          type: 'like',
          read: false,
          createdAt: '2026-12-31T08:00:00.000Z',
          updatedAt: '2026-12-31T08:00:00.000Z',
          groupCount: 2,
          groupedIds: ['n-grp-1', 'n-grp-2'],
        },
      ],
      unreadCount: 2,
    });

    vi.mocked(api.patch).mockResolvedValueOnce({
      data: { unreadCount: 0 },
    });

    await useNotificationStore.getState().markAsRead('n-grp-1', ['n-grp-1', 'n-grp-2']);

    expect(api.patch).toHaveBeenCalledWith('/api/notifications/n-grp-1/read', {
      ids: ['n-grp-1', 'n-grp-2'],
    });
    expect(useNotificationStore.getState().notifications[0].read).toBe(true);
    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });
});
