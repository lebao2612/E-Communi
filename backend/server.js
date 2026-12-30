const http = require('http'); // cần module này để tạo HTTP server
const dotenv = require('dotenv');

dotenv.config();

const {
  initSentry,
  captureBackendException,
  flushSentry,
} = require('./config/sentry');

initSentry();

const app = require('./app');
const { initRealtimeServices, closeRealtimeServices } = require('./services/realtimeService');
const { connectDatabase } = require('./config/database');
const logger = require('./utils/logger');

const server = http.createServer(app); // tạo server từ express app

const normalizedFeUrl = process.env.FE_URL ? process.env.FE_URL.trim().replace(/\/+$/, '') : '';

const allowedOrigins = [
  "http://localhost:3000",      // dev
  "https://ecommunity-frontend.vercel.app",
  "https://ecommunity-frontend.s3.amazonaws.com",
  "http://ecommunity-frontend.s3-website-ap-southeast-1.amazonaws.com",   // production
  "https://dsbzempbthi3k.cloudfront.net",
  "https://d2a111o6b1tvez.cloudfront.net",
  normalizedFeUrl,
].filter(Boolean);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDatabase();
    await initRealtimeServices({ app, server, allowedOrigins });

    server.listen(PORT, () => {
      logger.info({ port: PORT }, `Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Server bootstrap failed');
    captureBackendException(error, null, { phase: 'bootstrap' });
    await flushSentry(2000);
    process.exit(1);
  }
};

const handleShutdown = async (signal) => {
  logger.info({ signal }, 'Received shutdown signal — shutting down gracefully');
  try {
    await closeRealtimeServices();
  } catch (err) {
    logger.error({ err: err.message }, 'Error closing realtime services');
  }
  await flushSentry(2000);
  server.close(() => {
    process.exit(0);
  });
};

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logger.error({ err }, 'Unhandled promise rejection');
  captureBackendException(err, null, { mechanism: 'unhandledRejection' });
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception — flushing Sentry and exiting');
  captureBackendException(err, null, { mechanism: 'uncaughtException' });
  void flushSentry(2000).finally(() => process.exit(1));
});

process.on('SIGTERM', () => void handleShutdown('SIGTERM'));
process.on('SIGINT', () => void handleShutdown('SIGINT'));

startServer();
