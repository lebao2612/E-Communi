import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

import api from '../../api/axios';
import { useNotificationStore } from '../notificationStore';
import { AppNotification } from '../../types/notification';

const makeNotification = (id: string, read = false): AppNotification => ({
  _id: id,
  recipient: 'u1',
  sender: {
    _id: 'u2',
    username: 'bob',
    fullname: 'Bob',
    avatar: '',
    email: 'bob@test.local',
    coverImage: '',
    bio: '',
    createdAt: '2026-12-30T08:00:00.000Z',
    socialLinks: [],
  },
  type: 'like',
  read,
  createdAt: '2026-12-30T09:00:00.000Z',
  updatedAt: '2026-12-30T09:00:00.000Z',
});

describe('notificationStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().resetNotifications();
  });

  it('fetches notifications and supports optimistic markAsRead and markAllAsRead', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        notifications: [makeNotification('n1', false), makeNotification('n2', false)],
        unreadCount: 2,
        page: 1,
        totalPages: 1,
      },
    });
    vi.mocked(api.patch)
      .mockResolvedValueOnce({
        data: { notification: makeNotification('n1', true), unreadCount: 1 },
      })
      .mockResolvedValueOnce({ data: { ok: true } });

    await useNotificationStore.getState().fetchNotifications();
    expect(useNotificationStore.getState().unreadCount).toBe(2);

    await useNotificationStore.getState().markAsRead('n1');
    expect(useNotificationStore.getState().unreadCount).toBe(1);
    expect(useNotificationStore.getState().notifications[0].read).toBe(true);

    await useNotificationStore.getState().markAllAsRead();
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    expect(useNotificationStore.getState().notifications.every((n) => n.read)).toBe(true);
  });

  it('prepends realtime notification without duplicating existing id', () => {
    useNotificationStore.getState().addRealtimeNotification(makeNotification('n9', false));
    useNotificationStore.getState().addRealtimeNotification(makeNotification('n9', false));

    expect(useNotificationStore.getState().notifications).toHaveLength(1);
  });
});
