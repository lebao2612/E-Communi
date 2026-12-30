import { describe, it, expect, beforeEach } from 'vitest';
import { useMessageStore } from '../messageStore';

describe('messageStore — unified conversations & group chat', () => {
  beforeEach(() => {
    useMessageStore.setState({
      allUsers: [],
      conversations: [],
      selectedFriendId: null,
      selectedGroupId: null,
      messagesByGroupId: {},
      nextCursorByGroupId: {},
      hasMoreByGroupId: {},
      loadingOlderByGroupId: {},
      groupTypingByConvId: {},
    });
  });

  it('sorts conversations by lastMessageAt descending and updates group unread on inactive room', () => {
    const store = useMessageStore.getState();
    store.setConversations([
      {
        _id: 'g1',
        type: 'group',
        name: 'Team Old',
        lastMessageAt: '2026-12-30T08:00:00.000Z',
        unreadCount: 0,
      },
      {
        _id: 'direct:u2',
        type: 'direct',
        friendId: 'u2',
        name: 'Bob',
        lastMessageAt: '2026-12-30T09:00:00.000Z',
        unreadCount: 1,
      },
    ]);

    expect(useMessageStore.getState().conversations.map((c) => c._id)).toEqual(['direct:u2', 'g1']);

    // Incoming message in inactive group bumps unread & moves g1 to top
    store.appendGroupMessage(
      'g1',
      {
        _id: 'gm1',
        user1: 'u3',
        conversationId: 'g1',
        content: 'Hello team!',
        sentAt: '2026-12-30T10:00:00.000Z',
      },
      false
    );

    const state = useMessageStore.getState();
    expect(state.conversations[0]._id).toBe('g1');
    expect(state.conversations[0].unreadCount).toBe(1);

    store.resetGroupUnread('g1');
    expect(useMessageStore.getState().conversations[0].unreadCount).toBe(0);
  });

  it('supports group rename, reaction update, unsend, and removal', () => {
    const store = useMessageStore.getState();
    store.upsertConversation({
      _id: 'g2',
      type: 'group',
      name: 'Alpha',
      lastMessageAt: '2026-12-30T10:00:00.000Z',
      unreadCount: 0,
    });
    store.setSelectedGroupId('g2');
    store.setGroupMessages(
      'g2',
      [{ _id: 'gm10', user1: 'me', conversationId: 'g2', content: 'Hi' }],
      null,
      false
    );

    store.updateGroupConversation('g2', { name: 'Alpha Pro' });
    expect(useMessageStore.getState().conversations[0].name).toBe('Alpha Pro');

    store.updateGroupMessageReactions('g2', 'gm10', [{ userId: 'u2', emoji: '❤️' }]);
    expect(useMessageStore.getState().messagesByGroupId['g2'][0].reactions).toHaveLength(1);

    store.markGroupMessageUnsent('g2', 'gm10');
    expect(useMessageStore.getState().messagesByGroupId['g2'][0].isDeleted).toBe(true);

    store.removeGroupConversation('g2');
    expect(useMessageStore.getState().conversations).toHaveLength(0);
    expect(useMessageStore.getState().selectedGroupId).toBeNull();
  });

  it('resetMessageStore clears all cached messages, conversations, and selections on logout', () => {
    const store = useMessageStore.getState();
    store.upsertConversation({
      _id: 'g3',
      type: 'group',
      name: 'Private Team',
      lastMessageAt: '2026-12-30T10:00:00.000Z',
      unreadCount: 3,
    });
    store.setSelectedGroupId('g3');
    store.incrementUnreadCount('u9');
    store.appendMessage('u9', { _id: 'm99', user1: 'u9', user2: 'me', content: 'Secret DM' });

    store.resetMessageStore();
    const after = useMessageStore.getState();
    expect(after.conversations).toHaveLength(0);
    expect(after.selectedGroupId).toBeNull();
    expect(after.selectedFriendId).toBeNull();
    expect(after.unreadCountByFriendId).toEqual({});
    expect(after.messagesByFriendId).toEqual({});
    expect(after.messagesByGroupId).toEqual({});
  });
});
