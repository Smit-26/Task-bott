const mongoose = require('mongoose');
const config = require('../config');
const logger = require('../utils/logger');

async function connectMongo() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongo.uri, { serverSelectionTimeoutMS: 10000 });
  logger.info('mongo connected');
}

module.exports = { connectMongo, mongoose };
