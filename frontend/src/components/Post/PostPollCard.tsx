import React from 'react';
import { PostPoll } from '../../types/post';
import { extractEntityId, IdRef } from './postConstants';

export const formatPollRemaining = (
  expiresAt?: string | null,
  nowMs: number = Date.now()
): { text: string; expired: boolean } => {
  if (!expiresAt) return { text: 'Đang mở', expired: false };
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return { text: 'Đã kết thúc', expired: true };
  const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
  if (diffHours >= 24) {
    const days = Math.ceil(diffHours / 24);
    return { text: `Còn ${days} ngày`, expired: false };
  }
  if (diffHours >= 1) {
    return { text: `Còn ${diffHours} giờ`, expired: false };
  }
  const mins = Math.max(1, Math.ceil(diffMs / (60 * 1000)));
  return { text: `Còn ${mins} phút`, expired: false };
};

interface PostPollCardProps {
  postId: string;
  poll: PostPoll | null;
  currentUserId?: string;
  isVoting: boolean;
  onVote: (optionIndex: number) => Promise<void>;
}

const PostPollCard: React.FC<PostPollCardProps> = ({
  postId,
  poll,
  currentUserId,
  isVoting,
  onVote,
}) => {
  if (!poll || !Array.isArray(poll.options) || poll.options.length < 2) {
    return null;
  }

  const { text: remainingText, expired } = formatPollRemaining(poll.expiresAt);
  const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.votes?.length || 0), 0);
  const userVotedIndex = currentUserId
    ? poll.options.findIndex((opt) =>
        (opt.votes || []).some((v) => extractEntityId(v as IdRef) === currentUserId)
      )
    : -1;
  const showResults = userVotedIndex !== -1 || expired;

  return (
    <div className="post-poll-card" onClick={(e) => e.stopPropagation()}>
      <div className="poll-options">
        {poll.options.map((opt, idx) => {
          const voteCount = opt.votes?.length || 0;
          const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
          const isChosen = idx === userVotedIndex;
          return (
            <button
              key={`${postId}-poll-${idx}`}
              type="button"
              className={`poll-option-btn ${showResults ? 'revealed' : ''} ${isChosen ? 'chosen' : ''}`}
              disabled={showResults || isVoting}
              onClick={() => void onVote(idx)}
            >
              {showResults && <span className="poll-fill-bar" style={{ width: `${pct}%` }} />}
              <span className="poll-option-label">
                {isChosen && <i className="fa-solid fa-circle-check chosen-icon"></i>}
                <span>{opt.text}</span>
              </span>
              {showResults && <span className="poll-option-pct">{pct}%</span>}
            </button>
          );
        })}
      </div>
      <div className="poll-meta-row">
        <span>{totalVotes} lượt bình chọn</span>
        <span>·</span>
        <span className={expired ? 'poll-expired' : ''}>{remainingText}</span>
      </div>
    </div>
  );
};

export default PostPollCard;
