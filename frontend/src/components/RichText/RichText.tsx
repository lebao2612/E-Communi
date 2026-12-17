import React from 'react';
import { useNavigate } from 'react-router-dom';
import './RichText.scss';

interface RichTextProps {
    text?: string;
}

const TOKEN_REGEX = /(#[\p{L}\p{N}_]{1,50}|@[a-zA-Z0-9_.-]{2,32})/gu;

const RichText: React.FC<RichTextProps> = ({ text }) => {
    const navigate = useNavigate();

    if (!text) return null;

    const parts = text.split(TOKEN_REGEX);

    return (
        <>
            {parts.map((part, index) => {
                if (!part) return null;

                if (part.startsWith('#') && part.length > 1) {
                    const tag = part.slice(1).toLowerCase();
                    return (
                        <span
                            key={`ht-${index}-${tag}`}
                            className="rich-text-token rich-hashtag"
                            role="link"
                            tabIndex={0}
                            onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/hashtag/${encodeURIComponent(tag)}`);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    navigate(`/hashtag/${encodeURIComponent(tag)}`);
                                }
                            }}
                        >
                            {part}
                        </span>
                    );
                }

                if (part.startsWith('@') && part.length > 2) {
                    const username = part.slice(1);
                    return (
                        <span
                            key={`mn-${index}-${username}`}
                            className="rich-text-token rich-mention"
                            role="link"
                            tabIndex={0}
                            onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/${encodeURIComponent(username)}`);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    navigate(`/${encodeURIComponent(username)}`);
                                }
                            }}
                        >
                            {part}
                        </span>
                    );
                }

                return <React.Fragment key={`txt-${index}`}>{part}</React.Fragment>;
            })}
        </>
    );
};

export default RichText;
