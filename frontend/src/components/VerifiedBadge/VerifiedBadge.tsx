import React from 'react';

interface VerifiedBadgeProps {
    verified?: boolean;
    size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
    sm: '0.78rem',
    md: '0.92rem',
    lg: '1.1rem',
};

const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ verified, size = 'md' }) => {
    if (!verified) return null;

    return (
        <i
            className="fa-solid fa-circle-check bchatVerifiedBadge"
            title="Tài khoản đã xác minh"
            aria-label="Tài khoản đã xác minh"
            style={{
                color: '#eab308',
                fontSize: SIZE_MAP[size],
                marginLeft: '5px',
                verticalAlign: 'middle',
                flexShrink: 0,
            }}
        />
    );
};

export default VerifiedBadge;
