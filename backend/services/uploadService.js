const sharp = require('sharp');
const { uploadToCloudinary, allowedImageMimeTypes, allowedVideoMimeTypes } = require('../middleware/uploadMiddleware');
const { moderateImageBuffer } = require('./contentModerationService');
const { createHttpError } = require('../utils/errorHelpers');
const logger = require('../utils/logger');

const MAX_IMAGE_DIMENSION = 1920;
const WEBP_QUALITY = 80;

/**
 * Compress & convert JPEG/PNG/WebP images to WebP (q=80, max 1920px) using sharp.
 * Skips GIFs to preserve animation and falls back gracefully if optimization fails.
 */
const optimizeImageBuffer = async (buffer, mimetype) => {
    if (!buffer || mimetype === 'image/gif') {
        return { buffer, optimized: false };
    }

    try {
        const optimizedBuffer = await sharp(buffer)
            .rotate()
            .resize({
                width: MAX_IMAGE_DIMENSION,
                height: MAX_IMAGE_DIMENSION,
                fit: 'inside',
                withoutEnlargement: true,
            })
            .webp({ quality: WEBP_QUALITY, effort: 4 })
            .toBuffer();

        if (optimizedBuffer.length < buffer.length) {
            const savedPct = Math.round((1 - optimizedBuffer.length / buffer.length) * 100);
            logger.info(
                {
                    originalKb: Number((buffer.length / 1024).toFixed(1)),
                    optimizedKb: Number((optimizedBuffer.length / 1024).toFixed(1)),
                    savedPct,
                },
                '[sharp] Compressed image to WebP'
            );
            return { buffer: optimizedBuffer, optimized: true };
        }

        return { buffer, optimized: false };
    } catch (err) {
        logger.warn({ err: err.message }, '[sharp] Image optimization skipped, using original buffer');
        return { buffer, optimized: false };
    }
};

const mapModerationErrorToHttpError = (error) => {
    if (error.code === 'MODERATION_CONFIG_ERROR') {
        return createHttpError(error.message, 503);
    }

    if (error.code === 'MODERATION_AUTH_ERROR') {
        return createHttpError(error.message, 403);
    }

    if (error.code === 'MODERATION_RATE_LIMIT') {
        return createHttpError(error.message, 429);
    }

    if (error.code === 'MODERATION_SERVICE_ERROR') {
        return createHttpError(error.message, 503);
    }

    return error;
};

const uploadImage = async ({ file, userId: _userId }) => {
    try {
        const moderation = await moderateImageBuffer(file.buffer);

        if (moderation.enabled && moderation.blocked) {
            const error = createHttpError('Image rejected by content moderation policy', 403);
            error.details = {
                moderation: {
                    threshold: moderation.threshold,
                    scores: moderation.scores,
                },
            };
            throw error;
        }

        const { buffer: finalBuffer } = await optimizeImageBuffer(file.buffer, file.mimetype);
        const result = await uploadToCloudinary(finalBuffer);

        return {
            message: 'Image uploaded successfully',
            imageUrl: result.secure_url,
            publicId: result.public_id,
        };
    } catch (error) {
        throw mapModerationErrorToHttpError(error);
    }
};

const decodeOriginalFilename = (name = 'file') => {
    try {
        return Buffer.from(name, 'latin1').toString('utf8');
    } catch {
        return name;
    }
};

const uploadChatFile = async ({ file }) => {
    const isImage = allowedImageMimeTypes.has(file.mimetype);
    const isVideo = allowedVideoMimeTypes.has(file.mimetype);
    const decodedName = decodeOriginalFilename(file.originalname || 'file');

    try {
        if (isImage) {
            const moderation = await moderateImageBuffer(file.buffer);

            if (moderation.enabled && moderation.blocked) {
                const error = createHttpError('Ảnh bị từ chối bởi chính sách kiểm duyệt nội dung', 403);
                error.details = {
                    moderation: {
                        threshold: moderation.threshold,
                        scores: moderation.scores,
                    },
                };
                throw error;
            }
        }

        const safeName = decodedName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .replace(/[^\w.\-() ]+/g, '_');
        const uploadOptions = isImage
            ? { resource_type: 'image' }
            : isVideo
                ? { resource_type: 'video' }
                : { resource_type: 'raw', use_filename: true, unique_filename: true, filename_override: safeName };

        const finalBuffer = isImage
            ? (await optimizeImageBuffer(file.buffer, file.mimetype)).buffer
            : file.buffer;

        const result = await uploadToCloudinary(finalBuffer, 'e-community/chat', uploadOptions);

        return {
            url: result.secure_url,
            type: isImage ? 'image' : isVideo ? 'video' : 'file',
            name: decodedName,
            size: finalBuffer?.length || file.size || 0,
            mimeType: isImage && file.mimetype !== 'image/gif' ? 'image/webp' : (file.mimetype || 'application/octet-stream'),
        };
    } catch (error) {
        throw mapModerationErrorToHttpError(error);
    }
};

const uploadPostVideo = async ({ file }) => {
    const result = await uploadToCloudinary(file.buffer, 'e-community/posts/videos', {
        resource_type: 'video',
    });

    return {
        message: 'Video uploaded successfully',
        videoUrl: result.secure_url,
        publicId: result.public_id,
        type: 'video',
    };
};

const uploadChatAudio = async ({ file }) => {
    const result = await uploadToCloudinary(file.buffer, 'e-community/chat/audio', {
        resource_type: 'video',
    });

    return {
        message: 'Voice message uploaded successfully',
        attachment: {
            url: result.secure_url,
            type: 'audio',
            name: decodeOriginalFilename(file.originalname || 'voice-message.webm'),
            size: file.size || file.buffer?.length || 0,
            mimeType: file.mimetype || 'audio/webm',
        },
    };
};

module.exports = {
    uploadImage,
    uploadChatFile,
    uploadPostVideo,
    uploadChatAudio,
};
