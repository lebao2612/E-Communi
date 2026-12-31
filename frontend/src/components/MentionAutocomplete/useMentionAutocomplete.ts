import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../api/axios';

export interface MentionUserItem {
  _id: string;
  username: string;
  fullname: string;
  avatar?: string;
  isFollowing?: boolean;
}

interface ActiveMentionRange {
  start: number;
  end: number;
  query: string;
}

interface UseMentionAutocompleteOptions {
  value: string;
  onChange: (nextValue: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
}

const findActiveMention = (text: string, cursorPos: number): ActiveMentionRange | null => {
  const beforeCursor = text.slice(0, cursorPos);
  const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
  if (!match) return null;

  const query = match[1] ?? '';
  const atIndex = cursorPos - query.length - 1;
  if (atIndex < 0 || text[atIndex] !== '@') return null;

  return {
    start: atIndex,
    end: cursorPos,
    query,
  };
};

export const useMentionAutocomplete = ({
  value,
  onChange,
  inputRef,
}: UseMentionAutocompleteOptions) => {
  const [activeMention, setActiveMention] = useState<ActiveMentionRange | null>(null);
  const [suggestions, setSuggestions] = useState<MentionUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const requestSeqRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeMention = useCallback(() => {
    setActiveMention(null);
    setSuggestions([]);
    setHighlightedIndex(0);
  }, []);

  const syncMentionFromCursor = useCallback(
    (nextText: string, explicitCursor?: number | null) => {
      const el = inputRef.current;
      const cursor =
        typeof explicitCursor === 'number'
          ? explicitCursor
          : (el?.selectionStart ?? nextText.length);

      const found = findActiveMention(nextText, cursor);
      if (!found) {
        setActiveMention(null);
        setSuggestions([]);
        setHighlightedIndex(0);
        return;
      }
      setActiveMention(found);
    },
    [inputRef]
  );

  const mentionQuery = activeMention ? activeMention.query : null;
  const mentionStart = activeMention ? activeMention.start : null;

  useEffect(() => {
    if (mentionQuery === null || mentionStart === null) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    const currentSeq = ++requestSeqRef.current;

    debounceRef.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await api.get<{ users: MentionUserItem[] }>('/api/users/mentions/suggest', {
          params: { q: mentionQuery, limit: 6 },
        });
        if (requestSeqRef.current !== currentSeq) return;
        setSuggestions(res.data?.users || []);
        setHighlightedIndex(0);
      } catch {
        if (requestSeqRef.current !== currentSeq) return;
        setSuggestions([]);
      } finally {
        if (requestSeqRef.current === currentSeq) {
          setIsLoading(false);
        }
      }
    }, 140);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [mentionQuery, mentionStart]);

  const selectMentionUser = useCallback(
    (user: MentionUserItem) => {
      if (!activeMention) return;

      const insertion = `@${user.username} `;
      const nextValue =
        value.slice(0, activeMention.start) + insertion + value.slice(activeMention.end);
      const nextCursor = activeMention.start + insertion.length;

      onChange(nextValue);
      closeMention();

      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursor, nextCursor);
        }
      });
    },
    [activeMention, value, onChange, closeMention, inputRef]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>): boolean => {
      if (!activeMention) return false;

      if (e.key === 'Escape') {
        e.preventDefault();
        closeMention();
        return true;
      }

      if (suggestions.length === 0) return false;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
        return true;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return true;
      }

      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = suggestions[highlightedIndex] || suggestions[0];
        if (chosen) {
          selectMentionUser(chosen);
        }
        return true;
      }

      return false;
    },
    [activeMention, suggestions, highlightedIndex, closeMention, selectMentionUser]
  );

  return {
    isOpen: Boolean(activeMention),
    query: activeMention?.query ?? '',
    suggestions,
    isLoading: Boolean(activeMention) && isLoading,
    highlightedIndex,
    setHighlightedIndex,
    syncMentionFromCursor,
    selectMentionUser,
    handleKeyDown,
    closeMention,
  };
};
