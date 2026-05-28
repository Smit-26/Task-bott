const pino = require('pino');
const config = require('../config');

const logger = pino({
  level: config.logLevel,
  transport: config.env === 'production' ? undefined : { target: 'pino-pretty' },
});

module.exports = logger;
