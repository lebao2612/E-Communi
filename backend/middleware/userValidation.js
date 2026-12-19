const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');

const sanitizeSocialLinks = (links) => {
    if (!Array.isArray(links)) return [];
    const allowedPlatforms = new Set(['facebook', 'instagram', 'github', 'youtube', 'x', 'linkedin', 'tiktok', 'website']);
    const cleaned = [];

    for (const item of links.slice(0, 5)) {
        if (typeof item === 'string') {
            const url = item.trim();
            if (/^https?:\/\/.+/i.test(url)) {
                cleaned.push({ platform: 'website', url: url.slice(0, 300) });
            }
            continue;
        }
        if (item && typeof item === 'object' && typeof item.url === 'string') {
            const url = item.url.trim();
            if (!/^https?:\/\/.+/i.test(url)) continue;
            const rawPlatform = typeof item.platform === 'string' ? item.platform.trim().toLowerCase() : 'website';
            cleaned.push({
                platform: allowedPlatforms.has(rawPlatform) ? rawPlatform : 'website',
                url: url.slice(0, 300),
            });
        }
    }
    return cleaned;
};

const parseAllowedUpdates = (updates) => {
    const allowedUpdates = ['fullname', 'bio', 'avatar', 'coverImage', 'socialLinks'];
    const result = {};

    Object.keys(updates || {}).forEach((key) => {
        if (allowedUpdates.includes(key)) {
            result[key] = key === 'socialLinks' ? sanitizeSocialLinks(updates[key]) : updates[key];
        }
    });

    return result;
};

const validateUsernameParam = (req, res, next) => {
    const username = typeof req.params.username === 'string' ? req.params.username.trim() : '';

    if (!username) {
        return next(createHttpError('Username is required', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        username,
    };

    next();
};

const validateRegisterBody = (req, res, next) => {
    const { username, fullname, email, password, confirmPassword, avatar } = req.body;

    if (!username || !fullname || !email || !password || !confirmPassword) {
        return next(createHttpError('Vui lòng điền đầy đủ tất cả các trường', 400));
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (typeof email !== 'string' || !emailRegex.test(email.trim())) {
        return next(createHttpError('Định dạng email không hợp lệ', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        username: typeof username === 'string' ? username.trim() : username,
        fullname: typeof fullname === 'string' ? fullname.trim() : fullname,
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
        avatar,
    };

    next();
};

const validateLoginBody = (req, res, next) => {
    const identifier = req.body.identifier || req.body.username || req.body.email;

    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
        return next(createHttpError('Vui lòng nhập tên đăng nhập hoặc email', 400));
    }

    if (typeof req.body.password !== 'string' || !req.body.password) {
        return next(createHttpError('Mật khẩu là bắt buộc', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        identifier: identifier.trim(),
        username: identifier.trim(),
        password: req.body.password,
    };

    next();
};

const validateRefreshTokenBody = (req, res, next) => {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
        return next(createHttpError('No refresh token', 401));
    }

    req.validated = {
        ...(req.validated || {}),
        refreshToken,
    };

    next();
};

const validateUpdateUserBody = (req, res, next) => {
    const updates = parseAllowedUpdates(req.body);

    req.validated = {
        ...(req.validated || {}),
        updates,
    };

    next();
};

const validateUserIdParam = (req, res, next) => {
    const userId = req.params.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        return next(createHttpError('Invalid userId', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        userId,
    };

    next();
};

const validateForgotPasswordBody = (req, res, next) => {
    const identifier = req.body.identifier || req.body.email || req.body.username;

    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
        return next(createHttpError('Vui lòng nhập email hoặc tên đăng nhập', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        identifier: identifier.trim(),
    };

    next();
};

const validateVerifyOtpBody = (req, res, next) => {
    const { email, otp } = req.body;

    if (!email || typeof email !== 'string' || !email.trim()) {
        return next(createHttpError('Email là bắt buộc', 400));
    }

    if (!otp || !String(otp).trim()) {
        return next(createHttpError('Mã OTP là bắt buộc', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        email: email.trim().toLowerCase(),
        otp: String(otp).trim(),
    };

    next();
};

const validateResetPasswordBody = (req, res, next) => {
    const { email, resetToken, newPassword, confirmPassword } = req.body;

    if (!email || !resetToken || !newPassword || !confirmPassword) {
        return next(createHttpError('Vui lòng điền đầy đủ tất cả các trường', 400));
    }

    if (newPassword !== confirmPassword) {
        return next(createHttpError('Mật khẩu xác nhận không khớp', 400));
    }

    if (newPassword.length < 6) {
        return next(createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        email: email.trim().toLowerCase(),
        resetToken: String(resetToken).trim(),
        newPassword,
        confirmPassword,
    };

    next();
};

const validateChangePasswordBody = (req, res, next) => {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
        return next(createHttpError('Vui lòng điền đầy đủ tất cả các trường', 400));
    }

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || typeof confirmPassword !== 'string') {
        return next(createHttpError('Dữ liệu mật khẩu không hợp lệ', 400));
    }

    if (newPassword.length < 6) {
        return next(createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự', 400));
    }

    if (newPassword !== confirmPassword) {
        return next(createHttpError('Mật khẩu xác nhận không khớp', 400));
    }

    if (newPassword === currentPassword) {
        return next(createHttpError('Mật khẩu mới không được trùng với mật khẩu hiện tại', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        currentPassword,
        newPassword,
        confirmPassword,
    };

    next();
};

module.exports = {
    validateUsernameParam,
    validateRegisterBody,
    validateLoginBody,
    validateRefreshTokenBody,
    validateUpdateUserBody,
    validateUserIdParam,
    validateForgotPasswordBody,
    validateVerifyOtpBody,
    validateResetPasswordBody,
    validateChangePasswordBody,
};
