const cron = require('node-cron');
const expireClaims = require('./expireClaims');
const expireTasks = require('./expireTasks');
const sheetRetry = require('./sheetRetry');
const releaseScheduled = require('./releaseScheduled');
const liveStatusCheck = require('./liveStatusCheck');
const claimReminders = require('./claimReminders');
const logger = require('../utils/logger');

function startJobs(client) {
  // Every minute: expire stale claims + tasks, release scheduled tasks
  cron.schedule('* * * * *', () => {
    expireClaims.run(client).catch((err) => logger.error({ err }, 'expireClaims failed'));
    expireTasks.run(client).catch((err) => logger.error({ err }, 'expireTasks failed'));
    releaseScheduled.run(client).catch((err) => logger.error({ err }, 'releaseScheduled failed'));
    claimReminders.run(client).catch((err) => logger.error({ err }, 'claimReminders failed'));
  });

  // Every 5 min: retry failed sheet appends
  cron.schedule('*/5 * * * *', () => {
    sheetRetry.run().catch((err) => logger.error({ err }, 'sheetRetry failed'));
  });

  // Every 6h: delayed live-status check
  cron.schedule('0 */6 * * *', () => {
    liveStatusCheck.run().catch((err) => logger.error({ err }, 'liveStatusCheck failed'));
  });

  logger.info('cron jobs scheduled');
}

module.exports = { startJobs };
