import { describe, it, expect, beforeEach } from 'vitest';
import { useMessageStore } from '../messageStore';

describe('messageStore', () => {
  beforeEach(() => {
    useMessageStore.setState({
      allUsers: [],
      selectedFriendId: null,
      messagesByFriendId: {},
      nextCursorByFriendId: {},
      hasMoreByFriendId: {},
      loadingOlderByFriendId: {},
      unreadCountByFriendId: {},
      typingByFriendId: {},
      inputText: '',
      friendSearch: '',
    });
  });

  it('appends messages without duplicates and prepends older history', () => {
    const store = useMessageStore.getState();
    store.appendMessage('f1', { _id: 'm2', user1: 'me', user2: 'f1', content: 'Hi' });
    store.appendMessage('f1', { _id: 'm2', user1: 'me', user2: 'f1', content: 'Hi dup' });
    store.prependOlderMessages(
      'f1',
      [{ _id: 'm1', user1: 'f1', user2: 'me', content: 'Earlier' }],
      'm1',
      false
    );

    const list = useMessageStore.getState().messagesByFriendId['f1'];
    expect(list.map((m) => m._id)).toEqual(['m1', 'm2']);
    expect(useMessageStore.getState().hasMoreByFriendId['f1']).toBe(false);
  });

  it('marks sent messages read, updates reactions, and unsends cleanly', () => {
    const store = useMessageStore.getState();
    store.setConversation(
      'f1',
      [{ _id: 'm1', user1: 'me', user2: 'f1', content: 'Secret', isRead: false }],
      null,
      false
    );

    store.markSentMessagesRead('f1', 'me', '2026-12-30T10:00:00.000Z');
    expect(useMessageStore.getState().messagesByFriendId['f1'][0].isRead).toBe(true);

    store.updateMessageReactions('f1', 'm1', [{ userId: 'f1', emoji: '❤️' }]);
    expect(useMessageStore.getState().messagesByFriendId['f1'][0].reactions).toHaveLength(1);

    store.markMessageUnsent('f1', 'm1');
    const unsent = useMessageStore.getState().messagesByFriendId['f1'][0];
    expect(unsent.isDeleted).toBe(true);
    expect(unsent.content).toBe('');
    expect(unsent.reactions).toEqual([]);
  });

  it('tracks unread counters per friend', () => {
    const store = useMessageStore.getState();
    store.incrementUnreadCount('f1');
    store.incrementUnreadCount('f1');
    expect(useMessageStore.getState().unreadCountByFriendId['f1']).toBe(2);

    store.resetUnreadCount('f1');
    expect(useMessageStore.getState().unreadCountByFriendId['f1']).toBe(0);
  });
});
