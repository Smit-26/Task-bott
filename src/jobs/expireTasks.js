const { Task } = require('../models');
const TaskService = require('../services/TaskService');
const broadcast = require('../services/BroadcastService');
const logger = require('../utils/logger');

async function run(client) {
  const due = await Task.find({ status: 'open', expiresAt: { $lte: new Date() } }).limit(50);
  for (const t of due) {
    await TaskService.forceExpireTask(t._id, 'system');
    if (client) await broadcast.refresh(client, t._id).catch(() => {});
  }
  if (due.length) logger.info({ n: due.length }, 'tasks expired');
}

module.exports = { run };
