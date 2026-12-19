const multer = require('multer');

const {
    upload,
    chatUpload,
    videoUpload,
    audioUpload,
    allowedImageMimeTypes,
    allowedVideoMimeTypes,
    allowedAudioMimeTypes,
    normalizeMime,
    hasValidImageSignature,
} = require('./uploadMiddleware');
const { createHttpError } = require('../utils/errorHelpers');

const uploadSingleImage = (req, res, next) => {
    upload.single('image')(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            return next(createHttpError(error.message, 400));
        }

        return next(createHttpError(error.message || 'Invalid upload payload', 400));
    });
};

const uploadMultipleImages = (req, res, next) => {
    // Max 10 images per request
    upload.array('images', 10)(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            return next(createHttpError(error.message, 400));
        }

        return next(createHttpError(error.message || 'Invalid upload payload', 400));
    });
};

const validateUploadedImage = (req, res, next) => {
    if (!req.file) {
        return next(createHttpError('No file uploaded', 400));
    }

    if (!hasValidImageSignature(req.file.buffer, req.file.mimetype)) {
        return next(createHttpError('Invalid image file content', 400));
    }

    next();
};

const validateUploadedImages = (req, res, next) => {
    if (!req.files || req.files.length === 0) {
        return next(createHttpError('No files uploaded', 400));
    }

    for (const file of req.files) {
        if (!hasValidImageSignature(file.buffer, file.mimetype)) {
            return next(createHttpError('Invalid image file content', 400));
        }
    }

    next();
};

const uploadChatAttachments = (req, res, next) => {
    chatUpload.array('files', 5)(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            return next(createHttpError(error.message, 400));
        }

        return next(createHttpError(error.message || 'Invalid chat upload payload', 400));
    });
};

const validateChatAttachments = (req, res, next) => {
    if (!req.files || req.files.length === 0) {
        return next(createHttpError('No files uploaded', 400));
    }

    const MAX_IMAGE_OR_RAW_BYTES = 10 * 1024 * 1024;
    const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

    for (const file of req.files) {
        const isVideo = allowedVideoMimeTypes.has(file.mimetype);
        const maxAllowed = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_OR_RAW_BYTES;
        if (file.size > maxAllowed) {
            return next(
                createHttpError(
                    isVideo
                        ? 'Video vượt quá giới hạn 25MB'
                        : 'Ảnh hoặc tệp tài liệu vượt quá giới hạn 10MB',
                    400
                )
            );
        }

        if (allowedImageMimeTypes.has(file.mimetype)) {
            if (!hasValidImageSignature(file.buffer, file.mimetype)) {
                return next(createHttpError(`Nội dung ảnh không hợp lệ: ${file.originalname}`, 400));
            }
        }
    }

    next();
};

const uploadSingleVideo = (req, res, next) => {
    videoUpload.single('video')(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            const msg = error.code === 'LIMIT_FILE_SIZE'
                ? 'Video vượt quá giới hạn tối đa 25MB'
                : error.message;
            return next(createHttpError(msg, 400));
        }

        return next(createHttpError(error.message || 'Invalid video upload payload', 400));
    });
};

const validateUploadedVideo = (req, res, next) => {
    if (!req.file) {
        return next(createHttpError('Vui lòng chọn tệp video để tải lên', 400));
    }

    const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
    if (req.file.size > MAX_VIDEO_BYTES) {
        return next(createHttpError('Video vượt quá giới hạn tối đa 25MB', 400));
    }

    if (!allowedVideoMimeTypes.has(req.file.mimetype)) {
        return next(createHttpError('Chỉ hỗ trợ định dạng video MP4, WebM, MOV hoặc OGG', 400));
    }

    next();
};

const uploadSingleAudio = (req, res, next) => {
    audioUpload.single('audio')(req, res, (error) => {
        if (!error) {
            return next();
        }
        if (error instanceof multer.MulterError) {
            const msg = error.code === 'LIMIT_FILE_SIZE'
                ? 'Tin nhắn thoại vượt quá giới hạn 10MB'
                : error.message;
            return next(createHttpError(msg, 400));
        }
        return next(createHttpError(error.message || 'Tệp âm thanh không hợp lệ', 400));
    });
};

const validateUploadedAudio = (req, res, next) => {
    if (!req.file) {
        return next(createHttpError('Vui lòng gửi tệp âm thanh', 400));
    }
    if (!allowedAudioMimeTypes.has(normalizeMime(req.file.mimetype))) {
        return next(createHttpError('Định dạng âm thanh không được hỗ trợ', 400));
    }
    next();
};

module.exports = {
    uploadSingleImage,
    uploadMultipleImages,
    validateUploadedImage,
    validateUploadedImages,
    uploadChatAttachments,
    validateChatAttachments,
    uploadSingleVideo,
    validateUploadedVideo,
    uploadSingleAudio,
    validateUploadedAudio,
};
