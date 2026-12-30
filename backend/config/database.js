const mongoose = require('mongoose');
const logger = require('../utils/logger');

const connectDatabase = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is missing');
  }

  await mongoose.connect(process.env.MONGO_URI);
  logger.info('MongoDB connected');
};

module.exports = {
  connectDatabase,
};
