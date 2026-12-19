const multer = require('multer');
const cloudinary = require('../utils/cloudinary');

const allowedImageMimeTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
]);

const allowedVideoMimeTypes = new Set([
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/ogg',
]);

const allowedAudioMimeTypes = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/wav',
    'audio/x-wav',
    'audio/aac',
]);

const normalizeMime = (mime = '') => String(mime).split(';')[0].trim().toLowerCase();

const allowedChatFileMimeTypes = new Set([
    ...allowedImageMimeTypes,
    ...allowedVideoMimeTypes,
    'application/pdf',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const hasValidImageSignature = (buffer, mimetype) => {
    if (!buffer || buffer.length < 4) {
        return false;
    }

    if (mimetype === 'image/jpeg') {
        return buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
    }

    if (mimetype === 'image/png') {
        return (
            buffer.length >= 8 &&
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4E &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0D &&
            buffer[5] === 0x0A &&
            buffer[6] === 0x1A &&
            buffer[7] === 0x0A
        );
    }

    if (mimetype === 'image/gif') {
        return (
            buffer[0] === 0x47 &&
            buffer[1] === 0x49 &&
            buffer[2] === 0x46 &&
            buffer[3] === 0x38
        );
    }

    if (mimetype === 'image/webp') {
        return (
            buffer.length >= 12 &&
            buffer[0] === 0x52 && // R
            buffer[1] === 0x49 && // I
            buffer[2] === 0x46 && // F
            buffer[3] === 0x46 && // F
            buffer[8] === 0x57 && // W
            buffer[9] === 0x45 && // E
            buffer[10] === 0x42 && // B
            buffer[11] === 0x50 // P
        );
    }

    return false;
};

// Use memory storage to handle the file as a buffer
const storage = multer.memoryStorage();

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Limit file size to 5MB
    fileFilter: (req, file, cb) => {
        if (!allowedImageMimeTypes.has(file.mimetype)) {
            return cb(new Error('Only JPEG, PNG, WEBP, or GIF images are allowed'));
        }
        cb(null, true);
    },
});

const chatUpload = multer({
    storage: storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // Up to 25MB for video (images/docs validated <= 10MB)
    fileFilter: (req, file, cb) => {
        if (!allowedChatFileMimeTypes.has(file.mimetype)) {
            return cb(new Error('Định dạng tệp không được hỗ trợ (hỗ trợ ảnh, video MP4/WebM/MOV, PDF, Word, Excel, PowerPoint, TXT, ZIP)'));
        }
        cb(null, true);
    },
});

const videoUpload = multer({
    storage: storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // Up to 25MB for short video posts
    fileFilter: (req, file, cb) => {
        if (!allowedVideoMimeTypes.has(file.mimetype)) {
            return cb(new Error('Chỉ hỗ trợ định dạng video MP4, WebM, MOV hoặc OGG'));
        }
        cb(null, true);
    },
});

const audioUpload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // Up to 10MB for voice messages
    fileFilter: (req, file, cb) => {
        if (!allowedAudioMimeTypes.has(normalizeMime(file.mimetype))) {
            return cb(new Error('Định dạng âm thanh không được hỗ trợ (WebM, OGG, MP4, MP3, WAV)'));
        }
        cb(null, true);
    },
});

const uploadToCloudinary = (fileBuffer, folder = 'e-community', options = {}) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { folder, ...options },
            (error, result) => {
                if (error) {
                    return reject(error);
                }
                resolve(result);
            }
        );
        uploadStream.end(fileBuffer);
    });
};

module.exports = {
    upload,
    chatUpload,
    videoUpload,
    audioUpload,
    allowedImageMimeTypes,
    allowedVideoMimeTypes,
    allowedAudioMimeTypes,
    normalizeMime,
    uploadToCloudinary,
    hasValidImageSignature,
};
