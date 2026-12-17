export interface MessageAttachment {
    url: string;
    type: 'image' | 'video' | 'file';
    name?: string;
    size?: number;
    mimeType?: string;
}

export interface Message {
    _id?: string;
    user1: string;
    user2: string;
    content: string;
    attachments?: MessageAttachment[];
    messageType?: 'text' | 'media' | 'system';
    sentAt?: string;
    isRead?: boolean;
    readAt?: string | null;
}
