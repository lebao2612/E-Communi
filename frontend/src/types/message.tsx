export interface MessageAttachment {
    url: string;
    type: 'image' | 'video' | 'audio' | 'file';
    name?: string;
    size?: number;
    mimeType?: string;
    duration?: number;
}

export interface MessageReaction {
    userId: string;
    emoji: string;
}

export interface ReplyPreviewMessage {
    _id: string;
    user1: string;
    content?: string;
    messageType?: 'text' | 'media' | 'system';
    isDeleted?: boolean;
    attachments?: MessageAttachment[];
}

export interface Message {
    _id?: string;
    user1: string;
    user2: string;
    content: string;
    attachments?: MessageAttachment[];
    messageType?: 'text' | 'media' | 'system';
    replyTo?: string | ReplyPreviewMessage | null;
    reactions?: MessageReaction[];
    isDeleted?: boolean;
    sentAt?: string;
    isRead?: boolean;
    readAt?: string | null;
}
