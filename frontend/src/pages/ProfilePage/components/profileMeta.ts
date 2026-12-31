import { SocialLinkItem } from '../../../types/user';

export type FollowModalTab = 'followers' | 'following';
export type ProfileContentTab = 'posts' | 'replies' | 'media' | 'saved' | 'drafts';

export interface UserReplyItem {
  _id: string;
  content: string;
  createdAt: string;
  user?: { _id: string; username: string; fullname: string; avatar?: string };
  replyTo?: { _id: string; username: string; fullname: string } | null;
  postId?: {
    _id: string;
    content?: string;
    images?: string[];
    user?: { _id: string; username: string; fullname: string; avatar?: string };
  } | null;
}

export const SOCIAL_PLATFORM_META: Record<string, { icon: string; label: string }> = {
  facebook: { icon: 'fa-brands fa-facebook', label: 'Facebook' },
  instagram: { icon: 'fa-brands fa-instagram', label: 'Instagram' },
  github: { icon: 'fa-brands fa-github', label: 'GitHub' },
  youtube: { icon: 'fa-brands fa-youtube', label: 'YouTube' },
  x: { icon: 'fa-brands fa-x-twitter', label: 'X / Twitter' },
  linkedin: { icon: 'fa-brands fa-linkedin', label: 'LinkedIn' },
  tiktok: { icon: 'fa-brands fa-tiktok', label: 'TikTok' },
  website: { icon: 'fa-solid fa-link', label: 'Website' },
};

export const normalizeSocialLinks = (links?: Array<SocialLinkItem | string>): SocialLinkItem[] => {
  if (!Array.isArray(links)) return [];
  return links
    .map((item) => {
      if (typeof item === 'string' && /^https?:\/\//i.test(item.trim())) {
        return { platform: 'website', url: item.trim() };
      }
      if (
        item &&
        typeof item === 'object' &&
        typeof item.url === 'string' &&
        /^https?:\/\//i.test(item.url.trim())
      ) {
        return { platform: item.platform || 'website', url: item.url.trim() };
      }
      return null;
    })
    .filter((x): x is SocialLinkItem => Boolean(x));
};
