export interface SocialLinkItem {
  platform:
    | 'facebook'
    | 'instagram'
    | 'github'
    | 'youtube'
    | 'x'
    | 'linkedin'
    | 'tiktok'
    | 'website'
    | string;
  url: string;
}

export interface User {
  _id: string;
  username: string;
  fullname: string;
  email: string;
  avatar: string;
  coverImage: string;
  bio: string;
  createdAt: string;
  role?: 'user' | 'admin';
  isVerifiedBadge?: boolean;
  isSuspended?: boolean;
  isPrivateAccount?: boolean;
  twoFactorEnabled?: boolean;
  followRequests?: string[];
  pinnedPost?: string | null;
  socialLinks: Array<SocialLinkItem | string>;
  followers?: string[];
  following?: string[];
  savedPosts?: string[];
  blockedUsers?: string[];
  mutedUsers?: string[];
}
