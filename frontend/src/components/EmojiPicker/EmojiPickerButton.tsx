import React, { useState, useRef, useEffect, useMemo } from 'react';
import { EMOJI_CATEGORIES } from './emojiData';
import './EmojiPickerButton.scss';

const RECENT_STORAGE_KEY = 'bchat_recent_emojis';
const MAX_RECENT_EMOJIS = 16;

export interface EmojiPickerButtonProps {
    onSelect: (emoji: string) => void;
    placement?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    className?: string;
    ariaLabel?: string;
}

export const insertEmojiAtCursor = (
    inputEl: HTMLInputElement | HTMLTextAreaElement | null,
    currentValue: string,
    emoji: string,
    setValue: (next: string) => void
) => {
    if (!inputEl) {
        setValue(currentValue + emoji);
        return;
    }

    const start = inputEl.selectionStart ?? currentValue.length;
    const end = inputEl.selectionEnd ?? currentValue.length;
    const nextValue = currentValue.slice(0, start) + emoji + currentValue.slice(end);
    setValue(nextValue);

    const nextCursorPos = start + emoji.length;
    requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursorPos, nextCursorPos);
    });
};

const loadRecentEmojis = (): string[] => {
    try {
        const raw = localStorage.getItem(RECENT_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT_EMOJIS) : [];
    } catch {
        return [];
    }
};

const EmojiPickerButton: React.FC<EmojiPickerButtonProps> = ({
    onSelect,
    placement = 'top-right',
    className = '',
    ariaLabel = 'Chọn biểu tượng cảm xúc',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [activeCategory, setActiveCategory] = useState<string>('smileys');
    const [searchQuery, setSearchQuery] = useState('');
    const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());

    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    const filteredEmojis = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (q) {
            return EMOJI_CATEGORIES.flatMap(cat => cat.emojis)
                .filter(item => item.keywords.toLowerCase().includes(q) || item.char.includes(q))
                .map(item => item.char);
        }

        if (activeCategory === 'recent') {
            return recentEmojis;
        }

        const cat = EMOJI_CATEGORIES.find(c => c.id === activeCategory);
        return cat ? cat.emojis.map(item => item.char) : [];
    }, [searchQuery, activeCategory, recentEmojis]);

    const handleEmojiClick = (emoji: string) => {
        onSelect(emoji);

        const nextRecent = [emoji, ...recentEmojis.filter(item => item !== emoji)].slice(0, MAX_RECENT_EMOJIS);
        setRecentEmojis(nextRecent);
        try {
            localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(nextRecent));
        } catch {
            // Ignore storage quota errors
        }
    };

    return (
        <div className={`emoji-picker-wrapper ${className}`} ref={containerRef}>
            <button
                type="button"
                className={`emoji-trigger-btn ${isOpen ? 'active' : ''}`}
                onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(prev => !prev);
                }}
                aria-label={ariaLabel}
                title={ariaLabel}
            >
                <i className="fa-regular fa-face-smile"></i>
            </button>

            {isOpen && (
                <div
                    className={`emoji-popover placement-${placement}`}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="emoji-search-bar">
                        <i className="fa-solid fa-magnifying-glass search-icon"></i>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Tìm emoji (vd: cười, tim, fire)..."
                            autoFocus
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className="clear-search-btn"
                                onClick={() => setSearchQuery('')}
                                aria-label="Xóa tìm kiếm"
                            >
                                ×
                            </button>
                        )}
                    </div>

                    {!searchQuery && (
                        <div className="emoji-category-tabs">
                            {recentEmojis.length > 0 && (
                                <button
                                    type="button"
                                    className={`tab-btn ${activeCategory === 'recent' ? 'active' : ''}`}
                                    onClick={() => setActiveCategory('recent')}
                                    title="Gần đây"
                                >
                                    🕒
                                </button>
                            )}
                            {EMOJI_CATEGORIES.map(cat => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    className={`tab-btn ${activeCategory === cat.id ? 'active' : ''}`}
                                    onClick={() => setActiveCategory(cat.id)}
                                    title={cat.label}
                                >
                                    {cat.icon}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="emoji-grid">
                        {filteredEmojis.length > 0 ? (
                            filteredEmojis.map((emoji, idx) => (
                                <button
                                    key={`${emoji}-${idx}`}
                                    type="button"
                                    className="emoji-item-btn"
                                    onClick={() => handleEmojiClick(emoji)}
                                >
                                    {emoji}
                                </button>
                            ))
                        ) : (
                            <div className="emoji-empty">Không tìm thấy emoji phù hợp</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmojiPickerButton;
