const User = require('../models/User');
const { createHttpError } = require('../utils/errorHelpers');

const adminMiddleware = async (req, res, next) => {
    try {
        if (!req.userId) {
            return next(createHttpError('Vui lòng đăng nhập', 401));
        }

        const user = await User.findById(req.userId).select('role isSuspended').lean();
        if (!user || user.isSuspended) {
            return next(createHttpError('Tài khoản không hợp lệ hoặc đã bị khóa', 403));
        }

        if (user.role !== 'admin') {
            return next(createHttpError('Bạn không có quyền truy cập khu vực quản trị', 403));
        }

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = adminMiddleware;
