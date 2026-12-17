import { User } from "./user";

export type PostTypeKind = 'original' | 'repost' | 'quote';

export interface Post {
    _id: string;
    user?: User;
    image?: string;
    images?: string[];
    privacy?: string;
    content?: string;
    postType?: PostTypeKind;
    repostOf?: Post | string | null;
    quoteText?: string;
    repostCount?: number;
    repostedBy?: string[];
    hashtags?: string[];
    createdAt?: string;
    likes?: string[];
    comments?: string[] | any[];
    commentsCount?: number;
}