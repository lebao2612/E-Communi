export interface User {
    _id: string;
    username: string;
    fullname: string;
    email: string;
    avatar: string;
    coverImage: string;
    bio: string;
    createdAt: string;
    socialLinks: string[];
    followers?: string[];
    following?: string[];
    savedPosts?: string[];
    blockedUsers?: string[];
    mutedUsers?: string[];
}