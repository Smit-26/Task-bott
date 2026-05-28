const sheets = require('../services/SheetsService');
const { Submission, Task, Claim } = require('../models');
const logger = require('../utils/logger');

async function run() {
  // 1) Flush in-memory retry buffer
  await sheets.flushRetries();

  // 2) Backstop: any submission with sheetSynced=false older than 10m
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  const stuck = await Submission.find({ sheetSynced: false, createdAt: { $lte: cutoff } }).limit(50);
  for (const s of stuck) {
    const task = await Task.findById(s.taskId);
    const claim = await Claim.findById(s.claimId);
    if (task && claim) await sheets.appendSubmission(s, task, claim);
  }
  if (stuck.length) logger.info({ n: stuck.length }, 'sheet retry backstop ran');
}

module.exports = { run };
