const logger = require('../utils/logger');

module.exports = {
  name: 'ready',
  once: true,
  async execute(client) {
    logger.info({ tag: client.user.tag }, 'discord ready');
  },
};
