import { Comment } from '../../types/comment';

export const countCommentsInTree = (tree: Comment[]): number =>
  tree.reduce(
    (total, item) => total + 1 + (item.replies ? countCommentsInTree(item.replies) : 0),
    0
  );

export const updateCommentTree = (
  tree: Comment[],
  parentId: string,
  newReply: Comment
): Comment[] =>
  tree.map((comment) => {
    if (comment._id === parentId) {
      return {
        ...comment,
        replies: [...(comment.replies || []), newReply],
      };
    }
    if (comment.replies && comment.replies.length > 0) {
      return {
        ...comment,
        replies: updateCommentTree(comment.replies, parentId, newReply),
      };
    }
    return comment;
  });

export const removeCommentFromTree = (tree: Comment[], commentId: string): Comment[] =>
  tree
    .filter((comment) => comment._id !== commentId)
    .map((comment) => {
      if (comment.replies && comment.replies.length > 0) {
        return {
          ...comment,
          replies: removeCommentFromTree(comment.replies, commentId),
        };
      }
      return comment;
    });

export const updateCommentLikesInTree = (
  tree: Comment[],
  commentId: string,
  likes: string[]
): Comment[] =>
  tree.map((comment) => {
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

export const toggleCommentLikeOptimistic = (
  tree: Comment[],
  commentId: string,
  uid: string
): Comment[] =>
  tree.map((comment) => {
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
