const { AuditLog } = require('../models');
const logger = require('../utils/logger');

async function log({ actor = 'system', action, target, meta }) {
  try {
    await AuditLog.create({ actor, action, target: target ? String(target) : undefined, meta });
  } catch (err) {
    logger.error({ err, action }, 'audit log failed');
  }
}

module.exports = { log };
