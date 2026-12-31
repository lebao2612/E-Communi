import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PostPollCard from '../PostPollCard';
import { formatPollRemaining } from '../postConstants';

describe('PostPollCard', () => {
  it('renders open poll options and triggers onVote when clicked', () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    const futureDate = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    render(
      <PostPollCard
        postId="post-1"
        poll={{
          options: [
            { text: 'React', votes: [] },
            { text: 'Vue', votes: [] },
          ],
          expiresAt: futureDate,
        }}
        currentUserId="u1"
        isVoting={false}
        onVote={onVote}
      />
    );

    const reactBtn = screen.getByRole('button', { name: /React/i });
    fireEvent.click(reactBtn);
    expect(onVote).toHaveBeenCalledWith(0);
  });

  it('reveals percentages and disables voting once user has voted', () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    const futureDate = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();

    render(
      <PostPollCard
        postId="post-2"
        poll={{
          options: [
            { text: 'Dark Gold', votes: ['u1', 'u2', 'u3'] },
            { text: 'Light', votes: ['u4'] },
          ],
          expiresAt: futureDate,
        }}
        currentUserId="u1"
        isVoting={false}
        onVote={onVote}
      />
    );

    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('4 lượt bình chọn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dark Gold/i })).toBeDisabled();
  });

  it('formats expired poll timestamps accurately', () => {
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    expect(formatPollRemaining(pastIso)).toEqual({ text: 'Đã kết thúc', expired: true });
  });
});
