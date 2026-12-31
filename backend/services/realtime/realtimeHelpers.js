const mongoose = require('mongoose');
const logger = require('../../utils/logger');
const Notification = require('../../models/Notification');
const Message = require('../../models/Message');

const VALID_CALL_TYPES = new Set(['audio', 'video']);
const CALL_TIMEOUT_MS = 40000; // 40 seconds timeout for unanswered calls (Task 3.3)

const formatCallDuration = (durationMs) => {
  const totalSeconds = Math.max(1, Math.round(Math.max(0, Number(durationMs) || 0) / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds} giây`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
  }
  return seconds > 0 ? `${minutes} phút ${seconds} giây` : `${minutes} phút`;
};

const buildCallHistoryLabel = ({ type, outcome, durationMs = 0 }) => {
  const isVideo = type === 'video';
  const icon = isVideo ? '📹' : '📞';
  const callName = isVideo ? 'Cuộc gọi video' : 'Cuộc gọi thoại';

  switch (outcome) {
    case 'completed':
      return `${icon} ${callName} đã kết thúc • ${formatCallDuration(durationMs)}`;
    case 'rejected':
      return `${icon} ${callName} bị từ chối`;
    case 'cancelled':
      return `${icon} ${callName} đã bị hủy`;
    case 'missed':
    default:
      return `${icon} ${callName} nhỡ`;
  }
};

const isValidObjectId = (value) => {
  if (typeof value !== 'string') return false;
  return mongoose.Types.ObjectId.isValid(value);
};

const emitPayloadError = (socket, event, reason) => {
  socket.emit('payload_error', { event, reason });
  logger.warn({ event, reason }, 'Invalid socket payload');
};

const extractSocketToken = (socket) => {
  const authToken = socket.handshake?.auth?.token;
  if (authToken) {
    return String(authToken)
      .replace(/^Bearer\s+/i, '')
      .trim();
  }

  const authHeader = socket.handshake?.headers?.authorization;
  if (authHeader) {
    return String(authHeader)
      .replace(/^Bearer\s+/i, '')
      .trim();
  }

  return null;
};

const attachUpgradeMultiplexer = ({ server, peerUpgradeListeners, ioUpgradeListeners }) => {
  server.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '';
    if (reqUrl.startsWith('/peerjs')) {
      peerUpgradeListeners.forEach((fn) => fn.call(server, req, socket, head));
    } else if (reqUrl.startsWith('/socket.io')) {
      ioUpgradeListeners.forEach((fn) => fn.call(server, req, socket, head));
    } else {
      socket.destroy();
    }
  });
};

const emitAndDisconnectRoom = (ioInstance, room, event, reason, logContext = {}) => {
  if (!ioInstance || !room) return;
  try {
    ioInstance.to(room).emit(event, { reason });
    ioInstance.in(room).disconnectSockets(true);
    logger.info({ room, event, ...logContext }, 'Force-disconnected sockets');
  } catch (err) {
    logger.warn({ room, event, err: err.message }, 'Failed to force-disconnect sockets');
  }
};

const persistCallSystemMessageWithIO = async (
  io,
  { callerId, receiverId, type, outcome, durationMs = 0, notifyMissed = false }
) => {
  try {
    if (notifyMissed) {
      const notification = new Notification({
        recipient: receiverId,
        sender: callerId,
        type: 'missed_call',
      });
      await notification.save();
      await notification.populate('sender', 'username fullname avatar');
      io.to(receiverId).emit('new_notification', notification);
    }

    const content = buildCallHistoryLabel({ type, outcome, durationMs });
    const systemMsg = await Message.create({
      user1: callerId,
      user2: receiverId,
      content,
      messageType: 'system',
    });
    io.to(callerId).emit('receiveMessage', systemMsg);
    io.to(receiverId).emit('receiveMessage', systemMsg);
  } catch (err) {
    logger.error({ outcome, err: err.message }, 'Failed to persist call history');
  }
};

module.exports = {
  VALID_CALL_TYPES,
  CALL_TIMEOUT_MS,
  formatCallDuration,
  buildCallHistoryLabel,
  isValidObjectId,
  emitPayloadError,
  extractSocketToken,
  attachUpgradeMultiplexer,
  emitAndDisconnectRoom,
  persistCallSystemMessageWithIO,
};
