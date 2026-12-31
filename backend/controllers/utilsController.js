const linkPreviewService = require('../services/linkPreviewService');
const asyncHandler = require('../utils/asyncHandler');

const getLinkPreview = asyncHandler(async (req, res) => {
  const url = typeof req.query.url === 'string' ? req.query.url : '';
  const data = await linkPreviewService.fetchLinkPreview(url);
  res.status(200).json({
    message: 'Lấy thông tin xem trước liên kết thành công',
    data,
  });
});

module.exports = {
  getLinkPreview,
};
