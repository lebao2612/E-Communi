import { beforeEach, describe, expect, it } from 'vitest';
import { useMessageStore } from '../messageStore';

describe('messageStore Phase 17 (Task B3 — Edit & Pin state)', () => {
  beforeEach(() => {
    useMessageStore.getState().resetMessageStore();
  });

  it('updates edited direct message content across messages, pinned list, and conversation lastMessage', () => {
    const store = useMessageStore.getState();
    store.setAllUsers([
      {
        _id: 'f1',
        username: 'bob',
        fullname: 'Bob',
        email: 'bob@bchat.test',
        avatar: '',
        coverImage: '',
        bio: '',
        followers: [],
        following: [],
        createdAt: '2026-12-31T00:00:00.000Z',
        socialLinks: [],
      },
    ]);
    store.appendMessage('f1', {
      _id: 'm1',
      user1: 'me',
      user2: 'f1',
      content: 'Original text',
      messageType: 'text',
      sentAt: '2026-12-31T10:00:00.000Z',
    });
    store.setPinnedMessages('direct:f1', [
      { _id: 'm1', user1: 'me', user2: 'f1', content: 'Original text', messageType: 'text' },
    ]);

    useMessageStore
      .getState()
      .updateMessageContent('f1', 'm1', 'Edited text', '2026-12-31T10:05:00.000Z');

    const next = useMessageStore.getState();
    expect(next.messagesByFriendId.f1[0].content).toBe('Edited text');
    expect(next.messagesByFriendId.f1[0].editedAt).toBe('2026-12-31T10:05:00.000Z');
    expect(next.pinnedByScope['direct:f1'][0].content).toBe('Edited text');
    expect(next.conversations.find((c) => c._id === 'direct:f1')?.lastMessage?.content).toBe(
      'Edited text'
    );
  });

  it('removes unsent group message from pinnedByScope cleanly', () => {
    const store = useMessageStore.getState();
    store.setGroupMessages(
      'g1',
      [{ _id: 'gm1', user1: 'me', conversationId: 'g1', content: 'Notice', messageType: 'text' }],
      null,
      false
    );
    store.setPinnedMessages('group:g1', [
      { _id: 'gm1', user1: 'me', conversationId: 'g1', content: 'Notice', messageType: 'text' },
    ]);

    useMessageStore.getState().markGroupMessageUnsent('g1', 'gm1');

    const next = useMessageStore.getState();
    expect(next.messagesByGroupId.g1[0].isDeleted).toBe(true);
    expect(next.pinnedByScope['group:g1']).toHaveLength(0);
  });
});
