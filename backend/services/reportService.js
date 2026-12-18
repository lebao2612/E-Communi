const Report = require('../models/Report');
const { REPORT_REASONS } = require('../models/Report');
const Post = require('../models/Post');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');

const createReport = async ({ reporterId, targetType, targetId, reason, details = '' }) => {
    ensureObjectId(reporterId, 'reporterId');
    ensureObjectId(targetId, 'targetId');

    if (!['post', 'user'].includes(targetType)) {
        throw createHttpError('targetType phải là "post" hoặc "user"', 400);
    }

    if (!REPORT_REASONS.includes(reason)) {
        throw createHttpError('Lý do báo cáo không hợp lệ', 400);
    }

    if (targetType === 'user') {
        if (reporterId.toString() === targetId.toString()) {
            throw createHttpError('Bạn không thể tự báo cáo chính mình', 400);
        }
        const userExists = await User.exists({ _id: targetId });
        if (!userExists) {
            throw createHttpError('Tài khoản bị báo cáo không tồn tại', 404);
        }
    } else {
        const post = await Post.findById(targetId).select('user');
        if (!post) {
            throw createHttpError('Bài viết bị báo cáo không tồn tại', 404);
        }
        if (post.user && post.user.toString() === reporterId.toString()) {
            throw createHttpError('Bạn không thể báo cáo bài viết của chính mình', 400);
        }
    }

    const existing = await Report.findOne({
        reporter: reporterId,
        targetType,
        targetId,
    });

    if (existing) {
        throw createHttpError('Bạn đã gửi báo cáo cho nội dung này trước đó rồi', 409);
    }

    const normalizedDetails = typeof details === 'string' ? details.trim().slice(0, 500) : '';

    const report = await Report.create({
        reporter: reporterId,
        targetType,
        targetId,
        reason,
        details: normalizedDetails,
    });

    return {
        message: 'Đã tiếp nhận báo cáo của bạn. Cảm ơn bạn đã góp phần bảo vệ cộng đồng!',
        report,
    };
};

const getMyReports = async (reporterId) => {
    ensureObjectId(reporterId, 'reporterId');
    const reports = await Report.find({ reporter: reporterId })
        .sort({ createdAt: -1 })
        .limit(50);

    return {
        message: 'Lấy danh sách báo cáo thành công',
        data: reports,
    };
};

module.exports = {
    createReport,
    getMyReports,
};
