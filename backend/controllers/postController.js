const postService = require('../services/postService');
const asyncHandler = require('../utils/asyncHandler');

exports.getPostsByUserId = asyncHandler(async (req, res) => {
    const result = await postService.getPostsByUserId(req.validated.userId);
    res.status(200).json(result);
});

exports.getAllPosts = asyncHandler(async (req, res) => {
    const result = await postService.getAllPosts();
    res.status(200).json(result);
});

exports.upPost = asyncHandler(async (req, res) => {
    const result = await postService.createPost({
        userId: req.userId,
        content: req.validated.content,
        images: req.validated.images,
        privacy: req.validated.privacy,
    });

    res.status(201).json(result);
});

exports.getNewsFeed = asyncHandler(async (req, res) => {
    const result = await postService.getNewsFeedForUser({
        userId: req.validated.userId,
        cursor: req.validated.cursor,
        feed: req.validated.feed,
        limit: req.validated.limit,
    });
    res.status(200).json(result);
});

exports.toggleLike = asyncHandler(async (req, res) => {
    const result = await postService.toggleLike({
        postId: req.validated.postId,
        userId: req.userId,
    });

    res.status(200).json(result);
});

exports.getSinglePost = asyncHandler(async (req, res) => {
    const result = await postService.getSinglePostById(req.validated.postId);
    res.status(200).json(result);
});

exports.updatePost = asyncHandler(async (req, res) => {
    const result = await postService.updatePost({
        postId: req.validated.postId,
        userId: req.userId,
        content: req.validated.content,
        privacy: req.validated.privacy,
    });
    res.status(200).json(result);
});

exports.deletePost = asyncHandler(async (req, res) => {
    const result = await postService.deletePost({
        postId: req.validated.postId,
        userId: req.userId,
    });
    res.status(200).json(result);
});
