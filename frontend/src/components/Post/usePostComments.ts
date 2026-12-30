import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import { Comment } from '../../types/comment';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from './postConstants';
import {
  countCommentsInTree,
  removeCommentFromTree,
  toggleCommentLikeOptimistic,
  updateCommentLikesInTree,
  updateCommentTree,
} from './CommentThread';

interface UsePostCommentsOptions {
  postId: string;
  initialCount: number;
  defaultShowComments: boolean;
  currentUserId?: string;
}

export const usePostComments = ({
  postId,
  initialCount,
  defaultShowComments,
  currentUserId,
}: UsePostCommentsOptions) => {
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsCount, setCommentsCount] = useState<number>(initialCount);
  const [showComments, setShowComments] = useState(defaultShowComments);
  const [commentInput, setCommentInput] = useState('');
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Comment | null>(null);

  useEffect(() => {
    if (!defaultShowComments) return;
    let cancelled = false;
    setIsLoadingComments(true);
    api
      .get('/api/comments/post/' + postId)
      .then((res) => {
        if (cancelled) return;
        const fetchedTree: Comment[] = res.data.data || [];
        setComments(fetchedTree);
        setCommentsCount(countCommentsInTree(fetchedTree));
      })
      .catch((err) => console.error('Failed to fetch comments', err))
      .finally(() => {
        if (!cancelled) setIsLoadingComments(false);
      });
    return () => {
      cancelled = true;
    };
  }, [defaultShowComments, postId]);

  const handleToggleComments = async () => {
    if (!showComments) {
      setIsLoadingComments(true);
      try {
        const res = await api.get('/api/comments/post/' + postId);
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
      const res = await api.post('/api/comments/post/' + postId, { content: commentInput });
      setComments((prev) => [...prev, res.data.data]);
      setCommentsCount((prev) => prev + 1);
      setCommentInput('');
    } catch (err) {
      console.error('Failed to submit comment', err);
      toast.error(getApiErrorMessage(err, 'Không thể gửi bình luận.'));
    }
  };

  const handleReplyClick = useCallback((comment: Comment) => setReplyingTo(comment), []);
  const onCancelReply = useCallback(() => setReplyingTo(null), []);

  const handleAddReply = async (parentComment: Comment, content: string) => {
    try {
      const res = await api.post('/api/comments/post/' + postId, {
        content,
        parentId: parentComment._id,
      });
      setComments((prev) => updateCommentTree(prev, parentComment._id, res.data.data));
      setCommentsCount((prev) => prev + 1);
      setReplyingTo(null);
    } catch (err) {
      console.error('Failed to submit reply', err);
      toast.error(getApiErrorMessage(err, 'Không thể gửi câu trả lời.'));
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const res = await api.delete('/api/comments/' + commentId);
      const removedCount = typeof res.data?.deletedCount === 'number' ? res.data.deletedCount : 1;
      setComments((prev) => removeCommentFromTree(prev, commentId));
      setCommentsCount((prev) => Math.max(0, prev - removedCount));
    } catch (err) {
      console.error('Failed to delete comment', err);
    }
  };

  const handleToggleLikeComment = async (commentId: string) => {
    if (!currentUserId) return;
    setComments((prev) => toggleCommentLikeOptimistic(prev, commentId, currentUserId));
    try {
      const res = await api.put(`/api/comments/${commentId}/like`);
      if (Array.isArray(res.data?.likes)) {
        setComments((prev) => updateCommentLikesInTree(prev, commentId, res.data.likes));
      }
    } catch (err) {
      console.error('Failed to toggle comment like', err);
      setComments((prev) => toggleCommentLikeOptimistic(prev, commentId, currentUserId));
    }
  };

  return {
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
  };
};
