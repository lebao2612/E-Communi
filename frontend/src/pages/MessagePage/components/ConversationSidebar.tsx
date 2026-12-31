import React, { ChangeEvent, useMemo, useState } from 'react';
import images from '../../../assets/images';
import { User } from '../../../types/user';
import { ConversationItem, ConversationLastMessage } from '../../../types/message';
import { formatTimeAgo } from '../../../utils/dateUtils';
import { decodeDisplayFilename } from './messageHelpers';

type InboxFilter = 'all' | 'direct' | 'group';

const formatPreviewSnippet = (
  lastMessage: ConversationLastMessage | null | undefined,
  currentUserId?: string,
  isGroup = false
): string => {
  if (!lastMessage) return 'Bắt đầu cuộc trò chuyện';
  if (lastMessage.isDeleted) return 'Tin nhắn đã được thu hồi';

  let body = lastMessage.content?.trim() || '';
  if (!body) {
    const firstAtt = lastMessage.attachments?.[0];
    if (firstAtt?.type === 'image') body = '📷 Hình ảnh';
    else if (firstAtt?.type === 'video') body = '🎬 Video';
    else if (firstAtt?.type === 'audio') body = '🎙️ Tin nhắn thoại';
    else if (firstAtt?.type === 'file') body = `📎 ${decodeDisplayFilename(firstAtt.name)}`;
    else body = 'Tin nhắn mới';
  }

  if (lastMessage.messageType === 'system') return body;
  if (currentUserId && lastMessage.user1 === currentUserId) return `Bạn: ${body}`;
  if (isGroup && lastMessage.senderName) return `${lastMessage.senderName}: ${body}`;
  return body;
};

interface ConversationSidebarProps {
  currentUserId?: string;
  conversations: ConversationItem[];
  allUsers: User[];
  selectedFriendId: string | null;
  selectedGroupId: string | null;
  searchValue: string;
  onlineUserIds: Set<string>;
  onSearchChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onSelectFriend: (friend: User) => void;
  onSelectGroup: (groupId: string) => void;
  onOpenCreateGroup: () => void;
}

const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  currentUserId,
  conversations,
  allUsers,
  selectedFriendId,
  selectedGroupId,
  searchValue,
  onlineUserIds,
  onSearchChange,
  onSelectFriend,
  onSelectGroup,
  onOpenCreateGroup,
}) => {
  const [filter, setFilter] = useState<InboxFilter>('all');
  const query = searchValue.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (filter !== 'all' && conv.type !== filter) return false;
      if (!query) return true;
      return conv.name.toLowerCase().includes(query);
    });
  }, [conversations, filter, query]);

  const activeDirectFriendIds = useMemo(() => {
    return new Set(
      conversations
        .filter((c) => c.type === 'direct' && c.friendId)
        .map((c) => c.friendId as string)
    );
  }, [conversations]);

  const activeDraftFriend = useMemo(() => {
    if (filter === 'group' || !selectedFriendId || activeDirectFriendIds.has(selectedFriendId)) {
      return null;
    }
    const found = allUsers.find((u) => u._id === selectedFriendId) || null;
    if (!found) return null;
    if (
      query &&
      !found.fullname.toLowerCase().includes(query) &&
      !found.username.toLowerCase().includes(query)
    ) {
      return null;
    }
    return found;
  }, [allUsers, activeDirectFriendIds, filter, query, selectedFriendId]);

  const isInboxEmpty = filteredConversations.length === 0 && !activeDraftFriend;

  return (
    <div className="messageList">
      <div className="messageHeader">
        <div className="messageTitleRow">
          <h2>Tin nhắn</h2>
          <button
            type="button"
            className="createGroupBtn"
            onClick={onOpenCreateGroup}
            title="Tạo nhóm trò chuyện mới"
          >
            <i className="fa-solid fa-users-line" aria-hidden="true" />
            <span>+ Nhóm</span>
          </button>
        </div>

        <div className="inboxFilterTabs">
          {(['all', 'direct', 'group'] as InboxFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              className={`inboxFilterBtn ${filter === tab ? 'active' : ''}`}
              onClick={() => setFilter(tab)}
            >
              {tab === 'all' ? 'Tất cả' : tab === 'direct' ? 'Cá nhân' : 'Nhóm'}
            </button>
          ))}
        </div>

        <div className="inputSearch">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            className="searchMess"
            placeholder="Tìm kiếm cuộc trò chuyện..."
            onChange={onSearchChange}
            value={searchValue}
          />
        </div>
      </div>

      <div className="listFriendMessage">
        {activeDraftFriend && (
          <div
            className="friendMessage choosenFriend"
            key={`draft-${activeDraftFriend._id}`}
            onClick={() => onSelectFriend(activeDraftFriend)}
          >
            <div className="friendInfo">
              <div className="convAvatarWrap">
                <img
                  src={activeDraftFriend.avatar || images.avaFriend}
                  className="friend_ava"
                  alt={activeDraftFriend.fullname}
                />
                {onlineUserIds.has(activeDraftFriend._id) && <span className="convOnlineDot" />}
              </div>
              <div className="friendDetails">
                <div className="convTopRow">
                  <p className="friendName">{activeDraftFriend.fullname}</p>
                </div>
                <div className="convBottomRow">
                  <p className="convLastPreview">Cuộc trò chuyện mới</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {filteredConversations.map((conv) => {
          const isGroup = conv.type === 'group';
          const isSelected = isGroup
            ? selectedGroupId === conv._id
            : Boolean(conv.friendId && selectedFriendId === conv.friendId);
          const isOnline = !isGroup && Boolean(conv.friendId && onlineUserIds.has(conv.friendId));
          const previewText = formatPreviewSnippet(conv.lastMessage, currentUserId, isGroup);
          const timeText = conv.lastMessageAt ? formatTimeAgo(conv.lastMessageAt) : '';

          return (
            <div
              key={conv._id}
              className={`friendMessage ${isSelected ? 'choosenFriend' : ''} ${conv.unreadCount > 0 ? 'hasUnread' : ''}`}
              onClick={() => {
                if (isGroup) {
                  onSelectGroup(conv._id);
                } else if (conv.partner) {
                  onSelectFriend(conv.partner);
                }
              }}
            >
              <div className="friendInfo">
                <div className="convAvatarWrap">
                  {isGroup && !conv.avatar ? (
                    <div className="groupAvatarFallback" aria-hidden="true">
                      <i className="fa-solid fa-users" />
                    </div>
                  ) : (
                    <img
                      src={conv.avatar || images.avaFriend}
                      className="friend_ava"
                      alt={conv.name}
                    />
                  )}
                  {isOnline && <span className="convOnlineDot" />}
                </div>
                <div className="friendDetails">
                  <div className="convTopRow">
                    <p className="friendName">
                      {isGroup && <i className="fa-solid fa-user-group groupTagIcon" />}
                      <span>{conv.name}</span>
                    </p>
                    {timeText && <span className="convTimeLabel">{timeText}</span>}
                  </div>
                  <div className="convBottomRow">
                    <p className="convLastPreview">{previewText}</p>
                    {conv.unreadCount > 0 && (
                      <span className="convUnreadBadge">
                        {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {isInboxEmpty && (
          <div className="inboxEmptyState">
            <i className="fa-regular fa-comment-dots" aria-hidden="true" />
            <p className="inboxEmptyTitle">
              {query
                ? 'Không tìm thấy cuộc trò chuyện phù hợp'
                : filter === 'group'
                  ? 'Chưa có nhóm trò chuyện nào'
                  : 'Chưa có cuộc trò chuyện nào'}
            </p>
            {!query && (
              <span className="inboxEmptySub">
                {filter === 'group'
                  ? 'Bấm "+ Nhóm" ở góc trên để tạo nhóm mới.'
                  : 'Vào trang cá nhân bạn bè để nhắn tin hoặc tạo nhóm mới.'}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ConversationSidebar;
