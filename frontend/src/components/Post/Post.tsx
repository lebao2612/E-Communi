import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Post as PostType, PostPoll, ReplyPolicy } from '../../types/post';
import { User } from '../../types/user';
import { Comment } from '../../types/comment';
import { formatTimeAgo } from '../../utils/dateUtils';
import EmojiPickerButton, { insertEmojiAtCursor } from '../EmojiPicker/EmojiPickerButton';
import CustomSelect, { CustomSelectOption } from '../CustomSelect/CustomSelect';
import {
    useMentionAutocomplete,
    MentionSuggestionsPopover,
} from '../MentionAutocomplete/MentionAutocomplete';
import RichText from '../RichText/RichText';
import ReportModal from '../ReportModal/ReportModal';
import VerifiedBadge from '../VerifiedBadge/VerifiedBadge';
import './Post.scss';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';
import { useAuthStore } from '../../stores/authStore';
import { useFeedStore } from '../../stores/feedStore';
import { toast } from '../../stores/toastStore';

interface PostProps {
    post: PostType;
    currentUserAvatar?: string;
    lastPostElementRef?: (node: HTMLDivElement) => void;
    onPostUpdated?: (updatedPost: PostType) => void;
    onPostDeleted?: (postId: string) => void;
    onUnbookmarked?: (postId: string) => void;
    defaultShowComments?: boolean;
    isPinned?: boolean;
    onTogglePin?: (postId: string, pinned: boolean) => void;
}

const MAX_REPLY_DEPTH = 3;

const POST_PRIVACY_OPTIONS: CustomSelectOption<'public' | 'followers'>[] = [
    {
        value: 'public',
        label: 'Công khai',
        description: 'Mọi người trên BChat đều thấy',
        icon: 'fa-solid fa-earth-asia',
    },
    {
        value: 'followers',
        label: 'Người theo dõi',
        description: 'Chỉ người theo dõi bạn mới thấy',
        icon: 'fa-solid fa-user-group',
    },
];

const POST_REPLY_OPTIONS: CustomSelectOption<ReplyPolicy>[] = [
    {
        value: 'everyone',
        label: 'Mọi người',
        shortLabel: 'Bình luận: Mọi người',
        description: 'Bất kỳ ai cũng có thể trả lời',
        icon: 'fa-regular fa-comment-dots',
    },
    {
        value: 'followers',
        label: 'Người theo dõi',
        shortLabel: 'Bình luận: Người theo dõi',
        description: 'Chỉ người theo dõi bạn được trả lời',
        icon: 'fa-solid fa-user-check',
    },
    {
        value: 'nobody',
        label: 'Tắt bình luận',
        shortLabel: 'Tắt bình luận',
        description: 'Không ai có thể bình luận bài này',
        icon: 'fa-solid fa-comment-slash',
    },
];

interface CommentThreadProps {
    comments: Comment[];
    post: PostType;
    currentUser: User | null | undefined;
    currentUserAvatar?: string;
    onDeleteComment: (commentId: string) => Promise<void>;
    onToggleLikeComment: (commentId: string) => Promise<void>;
    onAddReply: (parentComment: Comment, content: string) => Promise<void>;
    onReplyClick: (comment: Comment) => void;
    replyingTo: Comment | null | undefined;
    onCancelReply: () => void;
    canComment?: boolean;
    depth?: number;
}

const CommentThread: React.FC<CommentThreadProps> = ({
    comments,
    post,
    currentUser,
    currentUserAvatar,
    onDeleteComment,
    onToggleLikeComment,
    onAddReply,
    onReplyClick,
    replyingTo,
    onCancelReply,
    canComment = true,
    depth = 0
}) => {
    if (depth >= MAX_REPLY_DEPTH) return null;

    return (
        <div className={depth > 0 ? 'comment-thread nested-thread' : 'comment-thread'}>
            {comments.map(comment => (
                <div key={comment._id} className={depth > 0 ? 'commentItem nested' : 'commentItem'}>
                    <img src={comment.user?.avatar} alt='ava' className='commentAva' />
                    <div className='commentBodyColumn'>
                        <div className='commentBubble'>
                            <div className='commentHeader'>
                                <p className='commentAuthor'>{comment.user?.fullname}</p>
                                {comment.replyTo && (
                                    <span className='reply-to-label'>
                                        <i className='fa-solid fa-reply'></i>
                                        @{comment.replyTo.username}
                                    </span>
                                )}
                                <span className='commentTime'>{formatTimeAgo(comment.createdAt)}</span>
                            </div>
                            <p className='commentContent'><RichText text={comment.content} /></p>
                            <div className='commentActions'>
                                {(() => {
                                    const commentLikes = comment.likes || [];
                                    const isCommentLiked = Boolean(
                                        currentUser?._id && commentLikes.includes(currentUser._id)
                                    );
                                    return (
                                        <button
                                            type='button'
                                            className={`comment-like-btn ${isCommentLiked ? 'liked' : ''}`}
                                            onClick={() => void onToggleLikeComment(comment._id)}
                                        >
                                            <i className={`${isCommentLiked ? 'fa-solid' : 'fa-regular'} fa-heart`}></i>
                                            <span>{commentLikes.length > 0 ? commentLikes.length : 'Thích'}</span>
                                        </button>
                                    );
                                })()}
                                {canComment && depth < MAX_REPLY_DEPTH - 1 && (
                                    <button
                                        type='button'
                                        className='reply-btn'
                                        onClick={() => onReplyClick(comment)}
                                    >
                                        <i className='fa-solid fa-reply'></i>
                                        <span>Trả lời</span>
                                    </button>
                                )}
                                {(() => {
                                    const isCommentAuthor = comment.user?._id === currentUser?._id;
                                    const isPostOwner = post.user?._id === currentUser?._id;
                                    if (isCommentAuthor || isPostOwner) {
                                        return (
                                            <div className='commentOptions'>
                                                <i className='fa-solid fa-ellipsis optionIcon'></i>
                                                <div className='optionsMenu'>
                                                    <button type='button' onClick={() => onDeleteComment(comment._id)}>Xóa</button>
                                                </div>
                                            </div>
                                        );
                                    }
                                    return null;
                                })()}
                            </div>
                        </div>

                        {replyingTo?._id === comment._id && (
                            <ReplyInput
                                parentComment={comment}
                                currentUserAvatar={currentUserAvatar}
                                onSubmit={onAddReply}
                                onCancel={onCancelReply}
                            />
                        )}

                        {comment.replies && comment.replies.length > 0 && (
                            <CommentThread
                                comments={comment.replies}
                                post={post}
                                currentUser={currentUser}
                                currentUserAvatar={currentUserAvatar}
                                onDeleteComment={onDeleteComment}
                                onToggleLikeComment={onToggleLikeComment}
                                onAddReply={onAddReply}
                                onReplyClick={onReplyClick}
                                replyingTo={replyingTo}
                                onCancelReply={onCancelReply}
                                canComment={canComment}
                                depth={depth + 1}
                            />
                        )}
                    </div>
                </div>
            ))}
        </div>
    );

};
interface ReplyInputProps {
    parentComment: Comment;
    currentUserAvatar?: string;
    onSubmit: (parentComment: Comment, content: string) => Promise<void>;
    onCancel: () => void;
}

const ReplyInput: React.FC<ReplyInputProps> = ({
    parentComment,
    currentUserAvatar,
    onSubmit,
    onCancel
}) => {
    const [replyContent, setReplyContent] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const replyInputRef = useRef<HTMLInputElement>(null);

    const handleSubmit = async () => {
        if (!replyContent.trim() || isSubmitting) return;
        setIsSubmitting(true);
        try {
            await onSubmit(parentComment, replyContent);
            setReplyContent('');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className='reply-input-container'>
            <img src={currentUserAvatar} alt='avatar' className='avaUser' />
            <div className='reply-input-wrapper'>
                <input
                    ref={replyInputRef}
                    type='text'
                    placeholder={'Reply to @' + (parentComment.user?.username || '') + '...'}
                    className='inputComment reply-input'
                    value={replyContent}
                    onChange={e => setReplyContent(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSubmit();
                        }
                    }}
                    autoFocus
                />
                <div className='reply-input-actions'>
                    <EmojiPickerButton
                        placement='top-right'
                        ariaLabel='Chèn emoji vào câu trả lời'
                        onSelect={(emoji) =>
                            insertEmojiAtCursor(replyInputRef.current, replyContent, emoji, setReplyContent)
                        }
                    />
                    <button type='button' className='cancel-btn' onClick={onCancel}>Hủy</button>
                    <button
                        type='button'
                        className='sendButton reply-submit-btn'
                        onClick={handleSubmit}
                        disabled={!replyContent.trim() || isSubmitting}
                    >
                        {isSubmitting ? 'Đang gửi...' : 'Gửi'}
                    </button>
                </div>
            </div>
        </div>
    );
};

const Post: React.FC<PostProps> = ({
    post,
    currentUserAvatar,
    lastPostElementRef,
    onPostUpdated,
    onPostDeleted,
    onUnbookmarked,
    defaultShowComments = false,
    isPinned = false,
    onTogglePin,
}) => {
    const { user } = useAuth();
    const setAuthUser = useAuthStore((state) => state.setUser);
    const navigate = useNavigate();
    const location = useLocation();
    const prependNewPost = useFeedStore((state) => state.prependNewPost);
    const updatePostInFeed = useFeedStore((state) => state.updatePostInFeed);
    const removePostFromFeed = useFeedStore((state) => state.removePostFromFeed);
    const [copiedLink, setCopiedLink] = useState(false);

    const isPureRepost = post.postType === 'repost';
    const isQuotePost = post.postType === 'quote';
    const populatedOriginal: PostType | null =
        post.repostOf && typeof post.repostOf === 'object' ? post.repostOf : null;
    const repostTarget = isPureRepost && populatedOriginal ? populatedOriginal : post;

    const [displayContent, setDisplayContent] = useState<string>(post.quoteText || post.content || '');
    const [displayPrivacy, setDisplayPrivacy] = useState<string>(post.privacy || 'public');
    const [displayReplyPolicy, setDisplayReplyPolicy] = useState<ReplyPolicy>(post.replyPolicy || 'everyone');
    const [isDeletedLocally, setIsDeletedLocally] = useState<boolean>(false);

    // Owner & Safety action menu + Edit / Delete / Report modal states (Tasks 5.1, 8.1, 8.2)
    const [showOwnerMenu, setShowOwnerMenu] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editContent, setEditContent] = useState<string>(post.quoteText || post.content || '');
    const [editPrivacy, setEditPrivacy] = useState<string>(post.privacy || 'public');
    const [editReplyPolicy, setEditReplyPolicy] = useState<ReplyPolicy>(post.replyPolicy || 'everyone');
    const [editError, setEditError] = useState<string | null>(null);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isDeletingPost, setIsDeletingPost] = useState(false);
    const [isReportModalOpen, setIsReportModalOpen] = useState(false);
    const [isSafetyBusy, setIsSafetyBusy] = useState(false);
    const ownerMenuRef = useRef<HTMLDivElement>(null);
    const editTextareaRef = useRef<HTMLTextAreaElement>(null);

    // Repost & Quote states (Task 6.1)
    const [showRepostMenu, setShowRepostMenu] = useState(false);
    const [isReposted, setIsReposted] = useState<boolean>(
        Boolean(user?._id && (repostTarget.repostedBy || []).includes(user._id))
    );
    const [repostCount, setRepostCount] = useState<number>(repostTarget.repostCount || 0);
    const [isRepostBusy, setIsRepostBusy] = useState(false);
    const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
    const [quoteInput, setQuoteInput] = useState('');
    const [quotePrivacy, setQuotePrivacy] = useState<'public' | 'followers'>('public');
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
    const repostMenuRef = useRef<HTMLDivElement>(null);
    const quoteTextareaRef = useRef<HTMLTextAreaElement>(null);

    // Bookmark state (Task 6.2)
    const [isBookmarked, setIsBookmarked] = useState<boolean>(
        Boolean((user?.savedPosts || []).some((id: any) => (typeof id === 'string' ? id : id?._id) === post._id))
    );
    const [isBookmarkBusy, setIsBookmarkBusy] = useState(false);

    const [isLiked, setIsLiked] = useState<boolean>(post.likes?.includes(user?._id || '') || false);
    const [likesCount, setLikesCount] = useState<number>(post.likes?.length || 0);
    const [comments, setComments] = useState<Comment[]>([]);
    const [commentsCount, setCommentsCount] = useState<number>(
        typeof post.commentsCount === 'number' ? post.commentsCount : (post.comments?.length || 0)
    );
    const [showComments, setShowComments] = useState(defaultShowComments);
    const [commentInput, setCommentInput] = useState('');
    const commentInputRef = useRef<HTMLInputElement>(null);
    const [isLoadingComments, setIsLoadingComments] = useState(false);

    const commentMention = useMentionAutocomplete({
        value: commentInput,
        onChange: setCommentInput,
        inputRef: commentInputRef,
    });
    const editMention = useMentionAutocomplete({
        value: editContent,
        onChange: setEditContent,
        inputRef: editTextareaRef,
    });
    const quoteMention = useMentionAutocomplete({
        value: quoteInput,
        onChange: setQuoteInput,
        inputRef: quoteTextareaRef,
    });

    useEffect(() => {
        if (!defaultShowComments) return;
        let cancelled = false;
        setIsLoadingComments(true);
        api.get('/api/comments/post/' + post._id)
            .then((res) => {
                if (cancelled) return;
                const fetchedTree: Comment[] = res.data.data || [];
                setComments(fetchedTree);
                const countTree = (tree: Comment[]): number =>
                    tree.reduce((sum, item) => sum + 1 + (item.replies ? countTree(item.replies) : 0), 0);
                setCommentsCount(countTree(fetchedTree));
            })
            .catch((err) => console.error('Failed to fetch comments', err))
            .finally(() => {
                if (!cancelled) setIsLoadingComments(false);
            });
        return () => {
            cancelled = true;
        };
    }, [defaultShowComments, post._id]);
    const [replyingTo, setReplyingTo] = useState<Comment | null>(null);
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

    // Poll voting state (Task 7.2)
    const [pollState, setPollState] = useState<PostPoll | null>(post.poll || null);
    const [isVotingPoll, setIsVotingPoll] = useState(false);

    const isPostOwner = Boolean(user?._id && post.user?._id === user._id);
    const isOriginalOwner = Boolean(user?._id && repostTarget.user?._id === user._id);
    const isFollowingAuthor = Boolean(
        post.user?._id &&
        (user?.following || []).some((item: any) => (typeof item === 'string' ? item : item?._id) === post.user?._id)
    );
    const canComment =
        isPostOwner ||
        displayReplyPolicy === 'everyone' ||
        (displayReplyPolicy === 'followers' && isFollowingAuthor);
    const mediaVideos = (post.media || []).filter((m) => m.type === 'video' && m.url);
    const mediaImageUrls = (post.media || []).filter((m) => m.type === 'image' && m.url).map((m) => m.url);
    const postImages = post.images?.length
        ? post.images
        : (mediaImageUrls.length ? mediaImageUrls : (post.image ? [post.image] : []));

    useEffect(() => {
        setPollState(post.poll || null);
    }, [post.poll]);

    useEffect(() => {
        setDisplayContent(post.quoteText || post.content || '');
        setDisplayPrivacy(post.privacy || 'public');
        setDisplayReplyPolicy(post.replyPolicy || 'everyone');
    }, [post.content, post.quoteText, post.privacy, post.replyPolicy]);

    useEffect(() => {
        setIsBookmarked(
            Boolean((user?.savedPosts || []).some((id: any) => (typeof id === 'string' ? id : id?._id) === post._id))
        );
    }, [user?.savedPosts, post._id]);

    useEffect(() => {
        setIsReposted(Boolean(user?._id && (repostTarget.repostedBy || []).includes(user._id)));
        setRepostCount(repostTarget.repostCount || 0);
    }, [repostTarget.repostedBy, repostTarget.repostCount, user?._id]);

    useEffect(() => {
        if (!showOwnerMenu && !showRepostMenu) return;
        const handleOutsideClick = (e: MouseEvent) => {
            if (ownerMenuRef.current && !ownerMenuRef.current.contains(e.target as Node)) {
                setShowOwnerMenu(false);
            }
            if (repostMenuRef.current && !repostMenuRef.current.contains(e.target as Node)) {
                setShowRepostMenu(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [showOwnerMenu, showRepostMenu]);

    const handleToggleRepost = async () => {
        if (isRepostBusy) return;
        setShowRepostMenu(false);
        setIsRepostBusy(true);
        const prevReposted = isReposted;
        const prevCount = repostCount;

        setIsReposted(!prevReposted);
        setRepostCount(prevReposted ? Math.max(0, prevCount - 1) : prevCount + 1);

        try {
            const res = await api.post(`/api/posts/${repostTarget._id}/repost`);
            setIsReposted(Boolean(res.data?.isReposted));
            if (typeof res.data?.repostCount === 'number') {
                setRepostCount(res.data.repostCount);
            }
            if (res.data?.isReposted && res.data?.post) {
                prependNewPost(res.data.post);
            } else if (!res.data?.isReposted && res.data?.removedRepostId) {
                removePostFromFeed(res.data.removedRepostId);
            }
        } catch (err) {
            console.error('Failed to toggle repost:', err);
            setIsReposted(prevReposted);
            setRepostCount(prevCount);
        } finally {
            setIsRepostBusy(false);
        }
    };

    const handleOpenQuoteModal = () => {
        setShowRepostMenu(false);
        setQuoteInput('');
        setQuotePrivacy('public');
        setQuoteError(null);
        setIsQuoteModalOpen(true);
    };

    const handleSubmitQuote = async () => {
        if (!quoteInput.trim()) {
            setQuoteError('Vui lòng nhập nhận xét trích dẫn của bạn.');
            return;
        }
        setIsSubmittingQuote(true);
        setQuoteError(null);
        try {
            const res = await api.post('/api/posts', {
                content: quoteInput.trim(),
                quoteText: quoteInput.trim(),
                repostOf: repostTarget._id,
                privacy: quotePrivacy,
            });
            if (res.data?.post) {
                prependNewPost(res.data.post);
            }
            if (!isOriginalOwner) {
                setRepostCount((prev) => prev + 1);
            }
            setIsQuoteModalOpen(false);
        } catch (err: any) {
            setQuoteError(err?.response?.data?.error || 'Không thể tạo bài trích dẫn. Vui lòng thử lại.');
        } finally {
            setIsSubmittingQuote(false);
        }
    };

    const handleToggleBookmark = async () => {
        if (!user || isBookmarkBusy) return;
        setIsBookmarkBusy(true);
        const prevBookmarked = isBookmarked;
        setIsBookmarked(!prevBookmarked);

        try {
            const res = await api.put(`/api/posts/${post._id}/bookmark`);
            const nextSaved = Boolean(res.data?.isBookmarked);
            setIsBookmarked(nextSaved);
            if (Array.isArray(res.data?.savedPosts)) {
                setAuthUser({ ...user, savedPosts: res.data.savedPosts });
            } else {
                const currentSaved = (user.savedPosts || []).map((id: any) => (typeof id === 'string' ? id : id?._id));
                const updatedSaved = nextSaved
                    ? Array.from(new Set([...currentSaved, post._id]))
                    : currentSaved.filter((id: string) => id !== post._id);
                setAuthUser({ ...user, savedPosts: updatedSaved });
            }
            if (!nextSaved) {
                onUnbookmarked?.(post._id);
            }
        } catch (err) {
            console.error('Failed to toggle bookmark:', err);
            setIsBookmarked(prevBookmarked);
        } finally {
            setIsBookmarkBusy(false);
        }
    };

    const handleOpenEditModal = () => {
        setEditContent(displayContent);
        setEditPrivacy(displayPrivacy);
        setEditReplyPolicy(displayReplyPolicy);
        setEditError(null);
        setShowOwnerMenu(false);
        setIsEditModalOpen(true);
    };

    const handleMuteAuthor = async () => {
        if (!post.user?._id || !user || isSafetyBusy) return;
        setShowOwnerMenu(false);
        setIsSafetyBusy(true);
        try {
            const res = await api.post(`/api/users/mute/${post.user._id}`);
            if (Array.isArray(res.data?.mutedUsers)) {
                setAuthUser({ ...user, mutedUsers: res.data.mutedUsers });
            }
            removePostFromFeed(post._id);
            setIsDeletedLocally(true);
            toast.info(`Đã tắt tiếng @${post.user.username}. Bạn có thể mở lại trong Cài đặt.`);
        } catch (err: any) {
            toast.error(err?.response?.data?.error || 'Không thể tắt tiếng người dùng này.');
        } finally {
            setIsSafetyBusy(false);
        }
    };

    const handleBlockAuthor = async () => {
        if (!post.user?._id || !user || isSafetyBusy) return;
        setShowOwnerMenu(false);
        setIsSafetyBusy(true);
        try {
            const res = await api.post(`/api/users/block/${post.user._id}`);
            if (Array.isArray(res.data?.blockedUsers)) {
                setAuthUser({
                    ...user,
                    blockedUsers: res.data.blockedUsers,
                    following: (user.following || []).filter(
                        (item: any) => (typeof item === 'string' ? item : item?._id) !== post.user?._id
                    ),
                });
            }
            removePostFromFeed(post._id);
            setIsDeletedLocally(true);
            toast.warning(`Đã chặn @${post.user.username}.`);
        } catch (err: any) {
            toast.error(err?.response?.data?.error || 'Không thể chặn người dùng này.');
        } finally {
            setIsSafetyBusy(false);
        }
    };

    const handleSaveEditPost = async () => {
        if (!editContent.trim() && postImages.length === 0 && mediaVideos.length === 0 && !pollState) {
            setEditError('Nội dung bài viết không được để trống.');
            return;
        }

        setIsSavingEdit(true);
        setEditError(null);
        try {
            const res = await api.patch(`/api/posts/${post._id}`, {
                content: editContent.trim(),
                privacy: editPrivacy,
                replyPolicy: editReplyPolicy,
            });
            const updated: PostType = res.data.post || {
                ...post,
                content: editContent.trim(),
                privacy: editPrivacy,
                replyPolicy: editReplyPolicy,
            };
            setDisplayContent(updated.content || '');
            setDisplayPrivacy(updated.privacy || editPrivacy);
            setDisplayReplyPolicy(updated.replyPolicy || editReplyPolicy);
            updatePostInFeed(updated);
            onPostUpdated?.(updated);
            setIsEditModalOpen(false);
            toast.success('Đã cập nhật bài viết!');
        } catch (err: any) {
            setEditError(err?.response?.data?.error || 'Không thể cập nhật bài viết. Vui lòng thử lại.');
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleConfirmDeletePost = async () => {
        setIsDeletingPost(true);
        try {
            await api.delete(`/api/posts/${post._id}`);
            removePostFromFeed(post._id);
            onPostDeleted?.(post._id);
            setIsDeleteModalOpen(false);
            setIsDeletedLocally(true);
        } catch (err) {
            console.error('Failed to delete post:', err);
        } finally {
            setIsDeletingPost(false);
        }
    };

    useEffect(() => {
        if (lightboxIndex === null) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setLightboxIndex(null);
            } else if (e.key === 'ArrowRight' && postImages.length > 1) {
                setLightboxIndex(prev => prev !== null ? (prev + 1) % postImages.length : null);
            } else if (e.key === 'ArrowLeft' && postImages.length > 1) {
                setLightboxIndex(prev => prev !== null ? (prev - 1 + postImages.length) % postImages.length : null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxIndex, postImages.length]);

    const handleLikeClick = async () => {
        setIsLiked(!isLiked);
        setLikesCount(prev => isLiked ? prev - 1 : prev + 1);
        try {
            await api.put('/api/posts/' + post._id + '/like');
        } catch (err) {
            console.error('Failed to toggle like', err);
            setIsLiked(!isLiked);
            setLikesCount(prev => isLiked ? prev + 1 : prev - 1);
        }
    };

    const countCommentsInTree = (tree: Comment[]): number => {
        return tree.reduce(
            (total, item) => total + 1 + (item.replies ? countCommentsInTree(item.replies) : 0),
            0
        );
    };

    const handleToggleComments = async () => {
        if (!showComments) {
            setIsLoadingComments(true);
            try {
                const res = await api.get('/api/comments/post/' + post._id);
                const fetchedTree: Comment[] = res.data.data || [];
                setComments(fetchedTree);
                setCommentsCount(countCommentsInTree(fetchedTree));
            } catch (err) {
                console.error('Failed to fetch comments', err);
            } finally {
                setIsLoadingComments(false);
            }
        }
        setShowComments(!showComments);
    };

    const handleCommentSubmit = async () => {
        if (!commentInput.trim()) return;
        try {
            const res = await api.post('/api/comments/post/' + post._id, { content: commentInput });
            setComments(prev => [...prev, res.data.data]);
            setCommentsCount(prev => prev + 1);
            setCommentInput('');
        } catch (err: any) {
            console.error('Failed to submit comment', err);
            toast.error(err?.response?.data?.error || 'Không thể gửi bình luận.');
        }
    };

    const handleReplyClick = useCallback((comment: Comment) => {
        setReplyingTo(comment);
    }, []);

    const onCancelReply = useCallback(() => {
        setReplyingTo(null);
    }, []);

    const handleAddReply = async (parentComment: Comment, content: string) => {
        try {
            const res = await api.post('/api/comments/post/' + post._id, {
                content,
                parentId: parentComment._id
            });
            setComments(prev => updateCommentTree(prev, parentComment._id, res.data.data));
            setCommentsCount(prev => prev + 1);
            setReplyingTo(null);
        } catch (err: any) {
            console.error('Failed to submit reply', err);
            toast.error(err?.response?.data?.error || 'Không thể gửi câu trả lời.');
        }
    };

    const handleDeleteComment = async (commentId: string) => {
        try {
            const res = await api.delete('/api/comments/' + commentId);
            const removedCount = typeof res.data?.deletedCount === 'number' ? res.data.deletedCount : 1;
            setComments(prev => removeCommentFromTree(prev, commentId));
            setCommentsCount(prev => Math.max(0, prev - removedCount));
        } catch (err) {
            console.error('Failed to delete comment', err);
        }
    };

    const updateCommentLikesInTree = (tree: Comment[], commentId: string, likes: string[]): Comment[] => {
        return tree.map((comment) => {
            if (comment._id === commentId) {
                return { ...comment, likes };
            }
            if (comment.replies && comment.replies.length > 0) {
                return {
                    ...comment,
                    replies: updateCommentLikesInTree(comment.replies, commentId, likes),
                };
            }
            return comment;
        });
    };

    const toggleCommentLikeOptimistic = (tree: Comment[], commentId: string, uid: string): Comment[] => {
        return tree.map((comment) => {
            if (comment._id === commentId) {
                const currentLikes = comment.likes || [];
                const alreadyLiked = currentLikes.includes(uid);
                const nextLikes = alreadyLiked
                    ? currentLikes.filter((id) => id !== uid)
                    : [...currentLikes, uid];
                return { ...comment, likes: nextLikes };
            }
            if (comment.replies && comment.replies.length > 0) {
                return {
                    ...comment,
                    replies: toggleCommentLikeOptimistic(comment.replies, commentId, uid),
                };
            }
            return comment;
        });
    };

    const handleToggleLikeComment = async (commentId: string) => {
        if (!user?._id) return;
        setComments((prev) => toggleCommentLikeOptimistic(prev, commentId, user._id));
        try {
            const res = await api.put(`/api/comments/${commentId}/like`);
            if (Array.isArray(res.data?.likes)) {
                setComments((prev) => updateCommentLikesInTree(prev, commentId, res.data.likes));
            }
        } catch (err) {
            console.error('Failed to toggle comment like', err);
            setComments((prev) => toggleCommentLikeOptimistic(prev, commentId, user._id));
        }
    };

    const updateCommentTree = (tree: Comment[], parentId: string, newReply: Comment): Comment[] => {
        return tree.map(comment => {
            if (comment._id === parentId) {
                return {
                    ...comment,
                    replies: [...(comment.replies || []), newReply]
                };
            }
            if (comment.replies && comment.replies.length > 0) {
                return {
                    ...comment,
                    replies: updateCommentTree(comment.replies, parentId, newReply)
                };
            }
            return comment;
        });
    };

    const removeCommentFromTree = (tree: Comment[], commentId: string): Comment[] => {
        return tree
            .filter(comment => comment._id !== commentId)
            .map(comment => {
                if (comment.replies && comment.replies.length > 0) {
                    return {
                        ...comment,
                        replies: removeCommentFromTree(comment.replies, commentId)
                    };
                }
                return comment;
            });
    };

    const renderPostImages = (imagesList: string[]) => {
        if (!imagesList || imagesList.length === 0) return null;
        if (imagesList.length === 1) {
            return (
                <img
                    src={imagesList[0]}
                    alt='Post'
                    className='img_content clickable-post-img'
                    onClick={() => setLightboxIndex(0)}
                />
            );
        }
        if (imagesList.length === 2) {
            return (
                <div className='post-images-grid-2'>
                    <img src={imagesList[0]} alt='Post 1' onClick={() => setLightboxIndex(0)} />
                    <img src={imagesList[1]} alt='Post 2' onClick={() => setLightboxIndex(1)} />
                </div>
            );
        }
        const remainingCount = imagesList.length - 3;
        return (
            <div className='post-images-grid-3'>
                <img src={imagesList[0]} alt='Post 1' onClick={() => setLightboxIndex(0)} />
                <div className='side-images'>
                    <img src={imagesList[1]} alt='Post 2' onClick={() => setLightboxIndex(1)} />
                    {remainingCount > 0 ? (
                        <div className='more-images-container' onClick={() => setLightboxIndex(2)}>
                            <img src={imagesList[2]} alt='Post 3' />
                            <div className='overlay'>+{remainingCount}</div>
                        </div>
                    ) : (
                        <img src={imagesList[2]} alt='Post 3' onClick={() => setLightboxIndex(2)} />
                    )}
                </div>
            </div>
        );
    };

    const handleCopyPostLink = async () => {
        const postUrl = `${window.location.origin}/post/${post._id}`;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(postUrl);
            } else {
                const ta = document.createElement('textarea');
                ta.value = postUrl;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2200);
        } catch (err) {
            console.error('Failed to copy link:', err);
        }
    };

    const handleOpenPostDetail = () => {
        const targetPath = `/post/${post._id}`;
        if (location.pathname !== targetPath) {
            navigate(targetPath);
        }
    };

    const handleVotePoll = async (optionIndex: number) => {
        if (!pollState || isVotingPoll) return;
        setIsVotingPoll(true);
        try {
            const res = await api.post(`/api/posts/${post._id}/vote`, { optionIndex });
            if (res.data?.poll) {
                setPollState(res.data.poll);
                updatePostInFeed({ ...post, poll: res.data.poll });
            }
            toast.success('Đã ghi nhận bình chọn của bạn!');
        } catch (err: any) {
            const msg = err?.response?.data?.error || 'Không thể bình chọn. Vui lòng thử lại.';
            toast.error(msg);
        } finally {
            setIsVotingPoll(false);
        }
    };

    const formatPollRemaining = (expiresAt?: string | null): { text: string; expired: boolean } => {
        if (!expiresAt) return { text: 'Đang mở', expired: false };
        const diffMs = new Date(expiresAt).getTime() - Date.now();
        if (diffMs <= 0) return { text: 'Đã kết thúc', expired: true };
        const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
        if (diffHours >= 24) {
            const days = Math.ceil(diffHours / 24);
            return { text: `Còn ${days} ngày`, expired: false };
        }
        if (diffHours >= 1) {
            return { text: `Còn ${diffHours} giờ`, expired: false };
        }
        const mins = Math.max(1, Math.ceil(diffMs / (60 * 1000)));
        return { text: `Còn ${mins} phút`, expired: false };
    };

    const renderPostPoll = () => {
        if (!pollState || !Array.isArray(pollState.options) || pollState.options.length < 2) {
            return null;
        }

        const { text: remainingText, expired } = formatPollRemaining(pollState.expiresAt);
        const totalVotes = pollState.options.reduce((sum, opt) => sum + (opt.votes?.length || 0), 0);
        const userVotedIndex = user?._id
            ? pollState.options.findIndex((opt) =>
                (opt.votes || []).some((v: any) => (typeof v === 'string' ? v : v?._id) === user._id)
            )
            : -1;
        const showResults = userVotedIndex !== -1 || expired;

        return (
            <div className='post-poll-card' onClick={(e) => e.stopPropagation()}>
                <div className='poll-options'>
                    {pollState.options.map((opt, idx) => {
                        const voteCount = opt.votes?.length || 0;
                        const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                        const isChosen = idx === userVotedIndex;
                        return (
                            <button
                                key={`${post._id}-poll-${idx}`}
                                type='button'
                                className={`poll-option-btn ${showResults ? 'revealed' : ''} ${isChosen ? 'chosen' : ''}`}
                                disabled={showResults || isVotingPoll}
                                onClick={() => void handleVotePoll(idx)}
                            >
                                {showResults && (
                                    <span
                                        className='poll-fill-bar'
                                        style={{ width: `${pct}%` }}
                                    />
                                )}
                                <span className='poll-option-label'>
                                    {isChosen && <i className='fa-solid fa-circle-check chosen-icon'></i>}
                                    <span>{opt.text}</span>
                                </span>
                                {showResults && (
                                    <span className='poll-option-pct'>{pct}%</span>
                                )}
                            </button>
                        );
                    })}
                </div>
                <div className='poll-meta-row'>
                    <span>{totalVotes} lượt bình chọn</span>
                    <span>·</span>
                    <span className={expired ? 'poll-expired' : ''}>{remainingText}</span>
                </div>
            </div>
        );
    };

    const renderPostVideos = () => {
        if (mediaVideos.length === 0) return null;
        return (
            <div className='post-videos-wrap'>
                {mediaVideos.map((vid, idx) => (
                    <video
                        key={`${vid.url}-${idx}`}
                        src={vid.url}
                        controls
                        playsInline
                        preload='metadata'
                        className='post-video-player'
                        onClick={(e) => e.stopPropagation()}
                    />
                ))}
            </div>
        );
    };

    const renderEmbeddedOriginal = () => {
        if (!isPureRepost && !isQuotePost) return null;

        if (!populatedOriginal) {
            return (
                <div className='embeddedPostDeleted'>
                    <i className='fa-regular fa-circle-xmark'></i>
                    <span>Bài viết gốc không còn tồn tại</span>
                </div>
            );
        }

        const origImages = populatedOriginal.images?.length
            ? populatedOriginal.images
            : (populatedOriginal.image ? [populatedOriginal.image] : []);
        const origText = populatedOriginal.quoteText || populatedOriginal.content || '';

        return (
            <div
                className='embeddedOriginalCard'
                onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/post/${populatedOriginal._id}`);
                }}
                title='Mở bài viết gốc'
            >
                <div className='embeddedHeader'>
                    <img
                        src={populatedOriginal.user?.avatar}
                        alt={populatedOriginal.user?.fullname || 'Author'}
                        className='embeddedAva'
                        onClick={(e) => {
                            e.stopPropagation();
                            if (populatedOriginal.user?.username) {
                                navigate(`/${populatedOriginal.user.username}`);
                            }
                        }}
                    />
                    <div className='embeddedAuthorMeta'>
                        <span
                            className='embeddedAuthorName'
                            onClick={(e) => {
                                e.stopPropagation();
                                if (populatedOriginal.user?.username) {
                                    navigate(`/${populatedOriginal.user.username}`);
                                }
                            }}
                        >
                            {populatedOriginal.user?.fullname}
                        </span>
                        <span className='embeddedAuthorHandle'>@{populatedOriginal.user?.username}</span>
                        <span className='embeddedDate'>
                            · {populatedOriginal.createdAt ? formatTimeAgo(populatedOriginal.createdAt) : ''}
                        </span>
                    </div>
                </div>

                {origText && (
                    <p className='embeddedContent'>
                        <RichText text={origText} />
                    </p>
                )}

                {origImages.length > 0 && (
                    <div className={`embeddedImagesPreview ${origImages.length > 1 ? 'multi' : 'single'}`}>
                        {origImages.slice(0, 2).map((img, i) => (
                            <div className='embeddedThumbWrap' key={`${img}-${i}`}>
                                <img src={img} alt={`Original media ${i + 1}`} />
                                {i === 1 && origImages.length > 2 && (
                                    <span className='embeddedMoreBadge'>+{origImages.length - 2}</span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    if (isDeletedLocally) return null;

    return (
        <div className='friendPost' ref={lastPostElementRef}>
            {isPinned && (
                <div className='pinnedPostBanner'>
                    <i className='fa-solid fa-thumbtack'></i>
                    <span>Bài viết đã ghim</span>
                </div>
            )}
            {isPureRepost && (
                <div className='repostBanner'>
                    <i className='fa-solid fa-retweet'></i>
                    <span
                        onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
                    >
                        <strong>{post.user?.fullname}</strong> đã đăng lại
                    </span>
                </div>
            )}

            <div className='ownerPost'>
                <img
                    src={post.user?.avatar}
                    alt='ownerAva'
                    className='ownerAva'
                    onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
                    style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
                />
                <div className='ownerInfo'>
                    <p
                        className='ownerTag'
                        onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
                        style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
                    >
                        @{post.user?.username}
                    </p>
                    <div className='ownerMeta'>
                        <p
                            className='ownerName'
                            onClick={() => post.user?.username && navigate(`/${post.user.username}`)}
                            style={{ cursor: post.user?.username ? 'pointer' : 'default' }}
                        >
                            {post.user?.fullname}
                            <VerifiedBadge verified={post.user?.isVerifiedBadge} size='sm' />
                        </p>
                        <span
                            className='postDate clickableDate'
                            onClick={handleOpenPostDetail}
                            title='Xem chi tiết bài viết'
                        >
                            {post.createdAt ? formatTimeAgo(post.createdAt) : ''}
                        </span>
                        <span className='privacyIcon'>
                            {displayPrivacy === 'public' ? (
                                <i className='fa-solid fa-globe' title='Public'></i>
                            ) : (
                                <i className='fa-solid fa-users' title='Followers'></i>
                            )}
                        </span>
                        {displayReplyPolicy !== 'everyone' && (
                            <span
                                className='replyPolicyBadge'
                                title={
                                    displayReplyPolicy === 'nobody'
                                        ? 'Tác giả đã tắt bình luận'
                                        : 'Chỉ người theo dõi mới có thể bình luận'
                                }
                            >
                                <i
                                    className={`fa-solid ${
                                        displayReplyPolicy === 'nobody' ? 'fa-comment-slash' : 'fa-user-check'
                                    }`}
                                ></i>
                            </span>
                        )}
                    </div>
                </div>

                {user && (
                    <div className='postOwnerActions' ref={ownerMenuRef}>
                        <button
                            type='button'
                            className='postMenuTrigger'
                            aria-label='Tùy chọn bài viết'
                            onClick={() => setShowOwnerMenu((prev) => !prev)}
                        >
                            <i className='fa-solid fa-ellipsis'></i>
                        </button>
                        {showOwnerMenu && (
                            <div className='postOwnerDropdown'>
                                {isPostOwner ? (
                                    <>
                                        {!isPureRepost && (
                                            <button type='button' onClick={handleOpenEditModal}>
                                                <i className='fa-regular fa-pen-to-square'></i>
                                                <span>Chỉnh sửa bài viết</span>
                                            </button>
                                        )}
                                        <button
                                            type='button'
                                            onClick={async () => {
                                                setShowOwnerMenu(false);
                                                try {
                                                    const res = await api.put(`/api/users/pin-post/${post._id}`);
                                                    const nowPinned = Boolean(res.data?.pinnedPost && String(res.data.pinnedPost) === String(post._id));
                                                    if (user) {
                                                        setAuthUser({ ...user, pinnedPost: res.data?.pinnedPost || null });
                                                    }
                                                    onTogglePin?.(post._id, nowPinned);
                                                    toast.success(res.data?.message || (nowPinned ? 'Đã ghim bài viết!' : 'Đã bỏ ghim bài viết'));
                                                } catch (err: any) {
                                                    toast.error(err?.response?.data?.error || 'Không thể ghim bài viết.');
                                                }
                                            }}
                                        >
                                            <i className='fa-solid fa-thumbtack'></i>
                                            <span>{isPinned || user?.pinnedPost === post._id ? 'Bỏ ghim bài viết' : 'Ghim lên trang cá nhân'}</span>
                                        </button>
                                        <button
                                            type='button'
                                            className='dangerAction'
                                            onClick={() => {
                                                setShowOwnerMenu(false);
                                                setIsDeleteModalOpen(true);
                                            }}
                                        >
                                            <i className='fa-regular fa-trash-can'></i>
                                            <span>{isPureRepost ? 'Xóa bài đăng lại' : 'Xóa bài viết'}</span>
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        {post.user?._id && (
                                            <>
                                                <button
                                                    type='button'
                                                    disabled={isSafetyBusy}
                                                    onClick={() => void handleMuteAuthor()}
                                                >
                                                    <i className='fa-solid fa-volume-xmark'></i>
                                                    <span>Tắt tiếng @{post.user.username}</span>
                                                </button>
                                                <button
                                                    type='button'
                                                    className='dangerAction'
                                                    disabled={isSafetyBusy}
                                                    onClick={() => void handleBlockAuthor()}
                                                >
                                                    <i className='fa-solid fa-ban'></i>
                                                    <span>Chặn @{post.user.username}</span>
                                                </button>
                                            </>
                                        )}
                                        <button
                                            type='button'
                                            className='dangerAction'
                                            onClick={() => {
                                                setShowOwnerMenu(false);
                                                setIsReportModalOpen(true);
                                            }}
                                        >
                                            <i className='fa-regular fa-flag'></i>
                                            <span>Báo cáo bài viết</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className='contentPost'>
                {displayContent && (
                    <p
                        className='des_content clickableContent'
                        onClick={handleOpenPostDetail}
                        title='Xem chi tiết bài viết'
                    >
                        <RichText text={displayContent} />
                    </p>
                )}
                {renderPostImages(postImages)}
                {renderPostVideos()}
                {renderPostPoll()}
                {renderEmbeddedOriginal()}
            </div>

            <div className='interactPost'>
                <div className='interact-action' onClick={handleLikeClick}>
                    <i
                        className={isLiked ? 'fa-heart love_icon fa-solid is_loved' : 'fa-heart love_icon fa-regular'}
                    >
                    </i>
                    <span className='interact-count'>{likesCount}</span>
                </div>
                <div className='interact-action' onClick={handleToggleComments}>
                    <i className='fa-regular fa-comment comment_icon'></i>
                    <span className='interact-count'>{commentsCount}</span>
                </div>
                <div className='repostActionWrapper' ref={repostMenuRef}>
                    <div
                        className={`interact-action repost-action ${isReposted ? 'reposted' : ''}`}
                        onClick={() => setShowRepostMenu((prev) => !prev)}
                        title='Đăng lại hoặc trích dẫn bài viết'
                    >
                        <i className='fa-solid fa-retweet repost_icon'></i>
                        <span className='interact-count'>{repostCount}</span>
                    </div>
                    {showRepostMenu && (
                        <div className='repostDropdown'>
                            {!isOriginalOwner && (
                                <button
                                    type='button'
                                    disabled={isRepostBusy || (isPureRepost && !populatedOriginal)}
                                    onClick={() => void handleToggleRepost()}
                                >
                                    <i className='fa-solid fa-retweet'></i>
                                    <span>{isReposted ? 'Hủy đăng lại' : 'Đăng lại ngay'}</span>
                                </button>
                            )}
                            <button
                                type='button'
                                disabled={isPureRepost && !populatedOriginal}
                                onClick={handleOpenQuoteModal}
                            >
                                <i className='fa-solid fa-quote-left'></i>
                                <span>{isOriginalOwner ? 'Trích dẫn bài viết này' : 'Trích dẫn (Quote)'}</span>
                            </button>
                        </div>
                    )}
                </div>
                <div
                    className={`interact-action share-action ${copiedLink ? 'copied' : ''}`}
                    onClick={() => void handleCopyPostLink()}
                    title='Sao chép liên kết bài viết'
                >
                    <i className={`fa-solid ${copiedLink ? 'fa-check' : 'fa-share-nodes'} share_icon`}></i>
                    <span className='interact-count'>{copiedLink ? 'Đã sao chép!' : 'Chia sẻ'}</span>
                </div>
                <div
                    className={`interact-action bookmark-action ${isBookmarked ? 'bookmarked' : ''}`}
                    onClick={() => void handleToggleBookmark()}
                    title={isBookmarked ? 'Bỏ lưu bài viết' : 'Lưu bài viết'}
                >
                    <i className={`${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark bookmark_icon`}></i>
                </div>
            </div>

            <div className='break'></div>

            {showComments && (
                <div className='commentsSection'>
                    {isLoadingComments ? (
                        <p className='loadingComments'>Đang tải bình luận...</p>
                    ) : (
                        <CommentThread
                            comments={comments}
                            post={post}
                            currentUser={user}
                            currentUserAvatar={currentUserAvatar}
                            onDeleteComment={handleDeleteComment}
                            onToggleLikeComment={handleToggleLikeComment}
                            onAddReply={handleAddReply}
                            onReplyClick={handleReplyClick}
                            replyingTo={replyingTo}
                            onCancelReply={onCancelReply}
                            canComment={canComment}
                        />
                    )}
                </div>
            )}

            {canComment ? (
                <div className='writeComment'>
                    <img src={currentUserAvatar} alt='avatar' className='avaUser' />
                    <div className='mentionInputAnchor'>
                        <input
                            ref={commentInputRef}
                            type='text'
                            placeholder='Viết bình luận... (Hỗ trợ @nhắc đến)'
                            className='inputComment'
                            value={commentInput}
                            onChange={e => {
                                setCommentInput(e.target.value);
                                commentMention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
                            }}
                            onClick={e => commentMention.syncMentionFromCursor(commentInput, e.currentTarget.selectionStart)}
                            onKeyUp={e => {
                                if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                                commentMention.syncMentionFromCursor(e.currentTarget.value, e.currentTarget.selectionStart);
                            }}
                            onKeyDown={e => {
                                if (commentMention.handleKeyDown(e)) return;
                                if (e.key === 'Enter') handleCommentSubmit();
                            }}
                            onBlur={() => setTimeout(commentMention.closeMention, 120)}
                        />
                        <MentionSuggestionsPopover
                            isOpen={commentMention.isOpen}
                            query={commentMention.query}
                            suggestions={commentMention.suggestions}
                            isLoading={commentMention.isLoading}
                            highlightedIndex={commentMention.highlightedIndex}
                            onHoverIndex={commentMention.setHighlightedIndex}
                            onSelect={commentMention.selectMentionUser}
                            placement='top'
                        />
                    </div>
                    <EmojiPickerButton
                        placement='top-right'
                        ariaLabel='Chèn emoji vào bình luận'
                        onSelect={(emoji) =>
                            insertEmojiAtCursor(commentInputRef.current, commentInput, emoji, setCommentInput)
                        }
                    />
                    <i className='fa-regular fa-paper-plane sendButton' onClick={handleCommentSubmit}></i>
                </div>
            ) : (
                <div className='replyRestrictedNotice'>
                    <i
                        className={`fa-solid ${
                            displayReplyPolicy === 'nobody' ? 'fa-comment-slash' : 'fa-user-lock'
                        }`}
                    ></i>
                    <span>
                        {displayReplyPolicy === 'nobody'
                            ? 'Tác giả đã tắt bình luận cho bài viết này.'
                            : `Chỉ người theo dõi @${post.user?.username || 'tác giả'} mới có thể bình luận.`}
                    </span>
                </div>
            )}

            {lightboxIndex !== null && postImages.length > 0 && (
                <div className='post-lightbox-overlay' onClick={() => setLightboxIndex(null)}>
                    <div className='post-lightbox-topbar' onClick={e => e.stopPropagation()}>
                        <span className='lightbox-counter'>
                            {lightboxIndex + 1} / {postImages.length}
                        </span>
                        <button
                            type='button'
                            className='lightbox-close-btn'
                            aria-label='Đóng xem ảnh'
                            onClick={() => setLightboxIndex(null)}
                        >
                            ×
                        </button>
                    </div>

                    <div className='post-lightbox-stage' onClick={e => e.stopPropagation()}>
                        {postImages.length > 1 && (
                            <button
                                type='button'
                                className='lightbox-nav-btn prev'
                                aria-label='Ảnh trước'
                                onClick={() =>
                                    setLightboxIndex((lightboxIndex - 1 + postImages.length) % postImages.length)
                                }
                            >
                                ‹
                            </button>
                        )}

                        <img
                            src={postImages[lightboxIndex]}
                            alt={`Ảnh ${lightboxIndex + 1}`}
                            className='lightbox-main-img'
                        />

                        {postImages.length > 1 && (
                            <button
                                type='button'
                                className='lightbox-nav-btn next'
                                aria-label='Ảnh tiếp theo'
                                onClick={() => setLightboxIndex((lightboxIndex + 1) % postImages.length)}
                            >
                                ›
                            </button>
                        )}
                    </div>

                    {postImages.length > 1 && (
                        <div className='post-lightbox-thumbs' onClick={e => e.stopPropagation()}>
                            {postImages.map((imgUrl, idx) => (
                                <img
                                    key={`${imgUrl}-${idx}`}
                                    src={imgUrl}
                                    alt={`Thumbnail ${idx + 1}`}
                                    className={idx === lightboxIndex ? 'thumb active' : 'thumb'}
                                    onClick={() => setLightboxIndex(idx)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {isEditModalOpen && (
                <div className='postActionModalOverlay' onClick={() => setIsEditModalOpen(false)}>
                    <div className='postActionModal' onClick={(e) => e.stopPropagation()}>
                        <div className='postActionModalHeader'>
                            <h3>Chỉnh sửa bài viết</h3>
                            <button type='button' onClick={() => setIsEditModalOpen(false)}>×</button>
                        </div>
                        <div className='postActionModalBody'>
                            <div className='mentionInputAnchor'>
                                <textarea
                                    ref={editTextareaRef}
                                    className='editPostTextarea'
                                    rows={4}
                                    value={editContent}
                                    onChange={(e) => {
                                        setEditContent(e.target.value);
                                        editMention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
                                    }}
                                    onClick={(e) => editMention.syncMentionFromCursor(editContent, e.currentTarget.selectionStart)}
                                    onKeyUp={(e) => {
                                        if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                                        editMention.syncMentionFromCursor(e.currentTarget.value, e.currentTarget.selectionStart);
                                    }}
                                    onKeyDown={(e) => {
                                        editMention.handleKeyDown(e);
                                    }}
                                    onBlur={() => setTimeout(editMention.closeMention, 120)}
                                    placeholder='Nội dung bài viết...'
                                />
                                <MentionSuggestionsPopover
                                    isOpen={editMention.isOpen}
                                    query={editMention.query}
                                    suggestions={editMention.suggestions}
                                    isLoading={editMention.isLoading}
                                    highlightedIndex={editMention.highlightedIndex}
                                    onHoverIndex={editMention.setHighlightedIndex}
                                    onSelect={editMention.selectMentionUser}
                                    placement='bottom'
                                />
                            </div>
                            <div className='editPostToolbar'>
                                <EmojiPickerButton
                                    placement='top-left'
                                    ariaLabel='Chèn emoji khi sửa bài'
                                    onSelect={(emoji) =>
                                        insertEmojiAtCursor(editTextareaRef.current, editContent, emoji, setEditContent)
                                    }
                                />
                                <div className='editPolicySelectors'>
                                    <CustomSelect
                                        value={(editPrivacy === 'followers' ? 'followers' : 'public') as 'public' | 'followers'}
                                        options={POST_PRIVACY_OPTIONS}
                                        onChange={(val) => setEditPrivacy(val)}
                                        menuTitle='Ai có thể xem bài viết?'
                                        placement='top-right'
                                        compact
                                    />
                                    <CustomSelect
                                        value={editReplyPolicy}
                                        options={POST_REPLY_OPTIONS}
                                        onChange={setEditReplyPolicy}
                                        menuTitle='Ai có thể bình luận?'
                                        placement='top-right'
                                        compact
                                    />
                                </div>
                            </div>
                            {editError && <p className='editPostError'>{editError}</p>}
                        </div>
                        <div className='postActionModalFooter'>
                            <button
                                type='button'
                                className='modalCancelBtn'
                                onClick={() => setIsEditModalOpen(false)}
                            >
                                Hủy
                            </button>
                            <button
                                type='button'
                                className='modalPrimaryBtn'
                                disabled={isSavingEdit}
                                onClick={() => void handleSaveEditPost()}
                            >
                                {isSavingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isQuoteModalOpen && (
                <div className='postActionModalOverlay' onClick={() => setIsQuoteModalOpen(false)}>
                    <div className='postActionModal quotePostModal' onClick={(e) => e.stopPropagation()}>
                        <div className='postActionModalHeader'>
                            <h3>Trích dẫn bài viết</h3>
                            <button type='button' onClick={() => setIsQuoteModalOpen(false)}>×</button>
                        </div>
                        <div className='postActionModalBody'>
                            <div className='mentionInputAnchor'>
                                <textarea
                                    ref={quoteTextareaRef}
                                    className='editPostTextarea'
                                    rows={3}
                                    value={quoteInput}
                                    onChange={(e) => {
                                        setQuoteInput(e.target.value);
                                        quoteMention.syncMentionFromCursor(e.target.value, e.target.selectionStart);
                                    }}
                                    onClick={(e) => quoteMention.syncMentionFromCursor(quoteInput, e.currentTarget.selectionStart)}
                                    onKeyUp={(e) => {
                                        if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                                        quoteMention.syncMentionFromCursor(e.currentTarget.value, e.currentTarget.selectionStart);
                                    }}
                                    onKeyDown={(e) => {
                                        quoteMention.handleKeyDown(e);
                                    }}
                                    onBlur={() => setTimeout(quoteMention.closeMention, 120)}
                                    placeholder='Viết suy nghĩ của bạn... (Hỗ trợ #hashtag và @mention)'
                                    autoFocus
                                />
                                <MentionSuggestionsPopover
                                    isOpen={quoteMention.isOpen}
                                    query={quoteMention.query}
                                    suggestions={quoteMention.suggestions}
                                    isLoading={quoteMention.isLoading}
                                    highlightedIndex={quoteMention.highlightedIndex}
                                    onHoverIndex={quoteMention.setHighlightedIndex}
                                    onSelect={quoteMention.selectMentionUser}
                                    placement='bottom'
                                />
                            </div>
                            <div className='editPostToolbar'>
                                <EmojiPickerButton
                                    placement='top-left'
                                    ariaLabel='Chèn emoji khi trích dẫn'
                                    onSelect={(emoji) =>
                                        insertEmojiAtCursor(quoteTextareaRef.current, quoteInput, emoji, setQuoteInput)
                                    }
                                />
                                <CustomSelect
                                    value={quotePrivacy}
                                    options={POST_PRIVACY_OPTIONS}
                                    onChange={setQuotePrivacy}
                                    menuTitle='Ai có thể xem bài viết?'
                                    placement='bottom-right'
                                    compact
                                />
                            </div>
                            <div className='quotePreviewBox'>
                                <div className='quotePreviewAuthor'>
                                    <img src={repostTarget.user?.avatar} alt='' />
                                    <strong>{repostTarget.user?.fullname}</strong>
                                    <span>@{repostTarget.user?.username}</span>
                                </div>
                                <p className='quotePreviewText'>
                                    {repostTarget.quoteText || repostTarget.content || '(Bài viết có hình ảnh)'}
                                </p>
                            </div>
                            {quoteError && <p className='editPostError'>{quoteError}</p>}
                        </div>
                        <div className='postActionModalFooter'>
                            <button
                                type='button'
                                className='modalCancelBtn'
                                onClick={() => setIsQuoteModalOpen(false)}
                            >
                                Hủy
                            </button>
                            <button
                                type='button'
                                className='modalPrimaryBtn'
                                disabled={isSubmittingQuote || !quoteInput.trim()}
                                onClick={() => void handleSubmitQuote()}
                            >
                                {isSubmittingQuote ? 'Đang đăng...' : 'Đăng trích dẫn'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isDeleteModalOpen && (
                <div className='postActionModalOverlay' onClick={() => setIsDeleteModalOpen(false)}>
                    <div className='postActionModal confirmDeleteModal' onClick={(e) => e.stopPropagation()}>
                        <div className='postActionModalHeader'>
                            <h3>Xóa bài viết?</h3>
                            <button type='button' onClick={() => setIsDeleteModalOpen(false)}>×</button>
                        </div>
                        <div className='postActionModalBody'>
                            <p className='confirmDeleteText'>
                                Hành động này không thể hoàn tác. Toàn bộ bình luận thuộc bài viết này cũng sẽ bị xóa.
                            </p>
                        </div>
                        <div className='postActionModalFooter'>
                            <button
                                type='button'
                                className='modalCancelBtn'
                                onClick={() => setIsDeleteModalOpen(false)}
                            >
                                Hủy
                            </button>
                            <button
                                type='button'
                                className='modalDangerBtn'
                                disabled={isDeletingPost}
                                onClick={() => void handleConfirmDeletePost()}
                            >
                                {isDeletingPost ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <ReportModal
                isOpen={isReportModalOpen}
                onClose={() => setIsReportModalOpen(false)}
                targetType='post'
                targetId={post._id}
                targetLabel={post.user?.username ? `@${post.user.username}` : undefined}
            />
        </div>
    );
};

export default Post;