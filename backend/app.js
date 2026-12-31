const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const { generalLimiter } = require('./middleware/rateLimiter');
const requestContext = require('./middleware/requestContext');
const { getRealtimeAdapterMode } = require('./services/realtimeService');
const { isSentryEnabled, setupSentryExpressErrorHandler } = require('./config/sentry');

const app = express();
const { swaggerUi, specs } = require('./swagger');

const MONGO_READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

// Hỗ trợ reverse proxy trên Render / Cloud để rate-limiter và cookie hoạt động chuẩn xác
app.set('trust proxy', 1);

// Gắn X-Request-Id & structured request logger
app.use(requestContext);

// Cấu hình HTTP Security Headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = [
  'http://localhost:3000',
  'https://ecommunity-frontend.vercel.app',
  'https://ecommunity-frontend.s3.amazonaws.com',
  'http://ecommunity-frontend.s3-website-ap-southeast-1.amazonaws.com',
  'https://dsbzempbthi3k.cloudfront.net',
  'https://d2a111o6b1tvez.cloudfront.net',
  process.env.FE_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'sentry-trace', 'baggage'],
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json());

// Áp dụng Rate Limiting chung cho toàn bộ API
app.use('/api', generalLimiter);

app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

app.get('/health/ready', (req, res) => {
  const readyState = mongoose.connection.readyState;
  const mongoConnected = readyState === 1;
  const redisMode = getRealtimeAdapterMode();
  const statusCode = mongoConnected ? 200 : 503;

  res.status(statusCode).json({
    status: mongoConnected ? 'ready' : 'degraded',
    checks: {
      mongodb: {
        connected: mongoConnected,
        state: MONGO_READY_STATES[readyState] || 'unknown',
      },
      redis: {
        mode: redisMode,
      },
      sentry: {
        enabled: isSentryEnabled(),
      },
    },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Sử dụng route
const userRoutes = require('./routes/userRoutes');
const messageRoutes = require('./routes/messageRoutes');
const postRoutes = require('./routes/postRoutes');
const commentRoutes = require('./routes/commentRoutes');
const searchRoutes = require('./routes/searchRoutes');
const webrtcRoutes = require('./routes/webrtcRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const adminRoutes = require('./routes/adminRoutes');
const conversationRoutes = require('./routes/conversationRoutes');
const storyRoutes = require('./routes/storyRoutes');
const utilsRoutes = require('./routes/utilsRoutes');
const errorHandler = require('./middleware/errorHandler');

app.use('/api/users', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/webrtc', webrtcRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/utils', utilsRoutes);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));
setupSentryExpressErrorHandler(app);
app.use(errorHandler);

module.exports = app;
