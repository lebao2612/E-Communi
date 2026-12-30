import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Post as PostType, PostPoll, ReplyPolicy } from '../../types/post';
import RichText from '../RichText/RichText';
import ReportModal from '../ReportModal/ReportModal';
import './Post.scss';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';
import { useAuthStore } from '../../stores/authStore';
import { useFeedStore } from '../../stores/feedStore';
import { toast } from '../../stores/toastStore';
import { extractEntityId, getApiErrorMessage, IdRef } from './postConstants';
import { usePostComments } from './usePostComments';
import PostMediaGallery from './PostMediaGallery';
import PostPollCard from './PostPollCard';
import EmbeddedOriginalPost from './EmbeddedOriginalPost';
import PostHeader from './PostHeader';
import PostActionsBar from './PostActionsBar';
import PostCommentSection from './PostCommentSection';
import { DeletePostModal, EditPostModal, QuotePostModal } from './PostModals';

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

  const isPureRepost = post.postType === 'repost';
  const isQuotePost = post.postType === 'quote';
  const populatedOriginal: PostType | null =
    post.repostOf && typeof post.repostOf === 'object' ? post.repostOf : null;
  const repostTarget = isPureRepost && populatedOriginal ? populatedOriginal : post;

  const [copiedLink, setCopiedLink] = useState(false);
  const [displayContent, setDisplayContent] = useState<string>(post.quoteText || post.content || '');
  const [displayPrivacy, setDisplayPrivacy] = useState<string>(post.privacy || 'public');
  const [displayReplyPolicy, setDisplayReplyPolicy] = useState<ReplyPolicy>(
    post.replyPolicy || 'everyone'
  );
  const [isDeletedLocally, setIsDeletedLocally] = useState(false);

  const [showOwnerMenu, setShowOwnerMenu] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editContent, setEditContent] = useState<string>(post.quoteText || post.content || '');
  const [editPrivacy, setEditPrivacy] = useState<string>(post.privacy || 'public');
  const [editReplyPolicy, setEditReplyPolicy] = useState<ReplyPolicy>(
    post.replyPolicy || 'everyone'
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingPost, setIsDeletingPost] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSafetyBusy, setIsSafetyBusy] = useState(false);
  const ownerMenuRef = useRef<HTMLDivElement>(null);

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

  const [isBookmarked, setIsBookmarked] = useState<boolean>(
    Boolean((user?.savedPosts || []).some((id) => extractEntityId(id as IdRef) === post._id))
  );
  const [isBookmarkBusy, setIsBookmarkBusy] = useState(false);
  const [isLiked, setIsLiked] = useState<boolean>(post.likes?.includes(user?._id || '') || false);
  const [likesCount, setLikesCount] = useState<number>(post.likes?.length || 0);
  const [pollState, setPollState] = useState<PostPoll | null>(post.poll || null);
  const [isVotingPoll, setIsVotingPoll] = useState(false);

  const {
    comments,
    commentsCount,
    showComments,
    commentInput,
    setCommentInput,
    isLoadingComments,
    replyingTo,
    handleToggleComments,
    handleCommentSubmit,
    handleReplyClick,
    onCancelReply,
    handleAddReply,
    handleDeleteComment,
    handleToggleLikeComment,
  } = usePostComments({
    postId: post._id,
    initialCount:
      typeof post.commentsCount === 'number' ? post.commentsCount : post.comments?.length || 0,
    defaultShowComments,
    currentUserId: user?._id,
  });

  const isPostOwner = Boolean(user?._id && post.user?._id === user._id);
  const isOriginalOwner = Boolean(user?._id && repostTarget.user?._id === user._id);
  const isFollowingAuthor = Boolean(
    post.user?._id &&
      (user?.following || []).some((item) => extractEntityId(item as IdRef) === post.user?._id)
  );
  const canComment =
    isPostOwner ||
    displayReplyPolicy === 'everyone' ||
    (displayReplyPolicy === 'followers' && isFollowingAuthor);

  const mediaVideos = (post.media || []).filter((m) => m.type === 'video' && m.url);
  const mediaImageUrls = (post.media || [])
    .filter((m) => m.type === 'image' && m.url)
    .map((m) => m.url);
  const postImages = post.images?.length
    ? post.images
    : mediaImageUrls.length
      ? mediaImageUrls
      : post.image
        ? [post.image]
        : [];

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
      Boolean((user?.savedPosts || []).some((id) => extractEntityId(id as IdRef) === post._id))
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
      if (typeof res.data?.repostCount === 'number') setRepostCount(res.data.repostCount);
      if (res.data?.isReposted && res.data?.post) prependNewPost(res.data.post);
      else if (!res.data?.isReposted && res.data?.removedRepostId) {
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
      if (res.data?.post) prependNewPost(res.data.post);
      if (!isOriginalOwner) setRepostCount((prev) => prev + 1);
      setIsQuoteModalOpen(false);
    } catch (err) {
      setQuoteError(getApiErrorMessage(err, 'Không thể tạo bài trích dẫn. Vui lòng thử lại.'));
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
        const currentSaved = (user.savedPosts || []).map((id) => extractEntityId(id as IdRef));
        const updatedSaved = nextSaved
          ? Array.from(new Set([...currentSaved, post._id]))
          : currentSaved.filter((id) => id !== post._id);
        setAuthUser({ ...user, savedPosts: updatedSaved });
      }
      if (!nextSaved) onUnbookmarked?.(post._id);
    } catch (err) {
      console.error('Failed to toggle bookmark:', err);
      setIsBookmarked(prevBookmarked);
    } finally {
      setIsBookmarkBusy(false);
    }
  };

  const handlePinPost = async () => {
    setShowOwnerMenu(false);
    try {
      const res = await api.put(`/api/users/pin-post/${post._id}`);
      const nowPinned = Boolean(
        res.data?.pinnedPost && String(res.data.pinnedPost) === String(post._id)
      );
      if (user) setAuthUser({ ...user, pinnedPost: res.data?.pinnedPost || null });
      onTogglePin?.(post._id, nowPinned);
      toast.success(
        res.data?.message || (nowPinned ? 'Đã ghim bài viết!' : 'Đã bỏ ghim bài viết')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể ghim bài viết.'));
    }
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
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tắt tiếng người dùng này.'));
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
            (item) => extractEntityId(item as IdRef) !== post.user?._id
          ),
        });
      }
      removePostFromFeed(post._id);
      setIsDeletedLocally(true);
      toast.warning(`Đã chặn @${post.user.username}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể chặn người dùng này.'));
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
    } catch (err) {
      setEditError(getApiErrorMessage(err, 'Không thể cập nhật bài viết. Vui lòng thử lại.'));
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

  const handleLikeClick = async () => {
    const nextLiked = !isLiked;
    setIsLiked(nextLiked);
    setLikesCount((prev) => (nextLiked ? prev + 1 : prev - 1));
    try {
      await api.put('/api/posts/' + post._id + '/like');
    } catch (err) {
      console.error('Failed to toggle like', err);
      setIsLiked(!nextLiked);
      setLikesCount((prev) => (nextLiked ? prev - 1 : prev + 1));
    }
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
    if (location.pathname !== targetPath) navigate(targetPath);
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
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể bình chọn. Vui lòng thử lại.'));
    } finally {
      setIsVotingPoll(false);
    }
  };

  if (isDeletedLocally) return null;

  return (
    <div className="friendPost" ref={lastPostElementRef}>
      <PostHeader
        post={post}
        user={user}
        isPinned={isPinned}
        isPureRepost={isPureRepost}
        isPostOwner={isPostOwner}
        displayPrivacy={displayPrivacy}
        displayReplyPolicy={displayReplyPolicy}
        showOwnerMenu={showOwnerMenu}
        isSafetyBusy={isSafetyBusy}
        ownerMenuRef={ownerMenuRef}
        onToggleOwnerMenu={() => setShowOwnerMenu((prev) => !prev)}
        onOpenPostDetail={handleOpenPostDetail}
        onOpenEditModal={() => {
          setEditContent(displayContent);
          setEditPrivacy(displayPrivacy);
          setEditReplyPolicy(displayReplyPolicy);
          setEditError(null);
          setShowOwnerMenu(false);
          setIsEditModalOpen(true);
        }}
        onPinPost={handlePinPost}
        onOpenDeleteModal={() => {
          setShowOwnerMenu(false);
          setIsDeleteModalOpen(true);
        }}
        onMuteAuthor={handleMuteAuthor}
        onBlockAuthor={handleBlockAuthor}
        onOpenReportModal={() => {
          setShowOwnerMenu(false);
          setIsReportModalOpen(true);
        }}
      />

      <div className="contentPost">
        {displayContent && (
          <p
            className="des_content clickableContent"
            onClick={handleOpenPostDetail}
            title="Xem chi tiết bài viết"
          >
            <RichText text={displayContent} />
          </p>
        )}
        <PostMediaGallery images={postImages} videos={mediaVideos} />
        <PostPollCard
          postId={post._id}
          poll={pollState}
          currentUserId={user?._id}
          isVoting={isVotingPoll}
          onVote={handleVotePoll}
        />
        {(isPureRepost || isQuotePost) && (
          <EmbeddedOriginalPost originalPost={populatedOriginal} />
        )}
      </div>

      <PostActionsBar
        isLiked={isLiked}
        likesCount={likesCount}
        commentsCount={commentsCount}
        isReposted={isReposted}
        repostCount={repostCount}
        showRepostMenu={showRepostMenu}
        isOriginalOwner={isOriginalOwner}
        isRepostBusy={isRepostBusy}
        isPureRepost={isPureRepost}
        populatedOriginal={populatedOriginal}
        copiedLink={copiedLink}
        isBookmarked={isBookmarked}
        repostMenuRef={repostMenuRef}
        onLike={handleLikeClick}
        onToggleComments={handleToggleComments}
        onToggleRepostMenu={() => setShowRepostMenu((prev) => !prev)}
        onToggleRepost={handleToggleRepost}
        onOpenQuoteModal={() => {
          setShowRepostMenu(false);
          setQuoteInput('');
          setQuotePrivacy('public');
          setQuoteError(null);
          setIsQuoteModalOpen(true);
        }}
        onCopyLink={handleCopyPostLink}
        onToggleBookmark={handleToggleBookmark}
      />

      <div className="break"></div>

      <PostCommentSection
        post={post}
        user={user}
        currentUserAvatar={currentUserAvatar}
        showComments={showComments}
        isLoadingComments={isLoadingComments}
        comments={comments}
        replyingTo={replyingTo}
        canComment={canComment}
        displayReplyPolicy={displayReplyPolicy}
        commentInput={commentInput}
        onChangeCommentInput={setCommentInput}
        onSubmitComment={handleCommentSubmit}
        onDeleteComment={handleDeleteComment}
        onToggleLikeComment={handleToggleLikeComment}
        onAddReply={handleAddReply}
        onReplyClick={handleReplyClick}
        onCancelReply={onCancelReply}
      />

      <EditPostModal
        isOpen={isEditModalOpen}
        editContent={editContent}
        editPrivacy={editPrivacy}
        editReplyPolicy={editReplyPolicy}
        editError={editError}
        isSaving={isSavingEdit}
        onChangeContent={setEditContent}
        onChangePrivacy={setEditPrivacy}
        onChangeReplyPolicy={setEditReplyPolicy}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleSaveEditPost}
      />

      <QuotePostModal
        isOpen={isQuoteModalOpen}
        repostTarget={repostTarget}
        quoteInput={quoteInput}
        quotePrivacy={quotePrivacy}
        quoteError={quoteError}
        isSubmitting={isSubmittingQuote}
        onChangeQuote={setQuoteInput}
        onChangePrivacy={setQuotePrivacy}
        onClose={() => setIsQuoteModalOpen(false)}
        onSubmit={handleSubmitQuote}
      />

      <DeletePostModal
        isOpen={isDeleteModalOpen}
        isDeleting={isDeletingPost}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDeletePost}
      />

      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        targetType="post"
        targetId={post._id}
        targetLabel={post.user?.username ? `@${post.user.username}` : undefined}
      />
    </div>
  );
};

export default Post;
