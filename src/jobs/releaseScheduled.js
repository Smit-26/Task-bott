const { Task } = require('../models');
const TaskService = require('../services/TaskService');
const logger = require('../utils/logger');

const inflight = new Set();

async function run(client) {
  const now = new Date();
  // Exclude releaseAt:null (chain-waiting comment slots) — those advance only on previous submit.
  const due = await Task.find({
    status: 'scheduled',
    releaseAt: { $ne: null, $lte: now },
  }).limit(50);
  let n = 0;
  for (const t of due) {
    const key = String(t._id);
    if (inflight.has(key)) continue;
    inflight.add(key);
    try {
      await TaskService.releaseScheduled(t._id, client);
      n++;
    } catch (err) {
      logger.warn({ err, taskCode: t.taskCode }, 'release scheduled failed');
    } finally {
      inflight.delete(key);
    }
  }
  if (n) logger.info({ n }, 'scheduled tasks broadcast');
}

module.exports = { run };
