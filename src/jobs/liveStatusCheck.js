const dayjs = require('dayjs');
const { Submission } = require('../models');
const LiveCheckService = require('../services/LiveCheckService');
const config = require('../config');
const logger = require('../utils/logger');

const SLEEP_MS = 1100; // reddit ~1 req/s for unauthed

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function run() {
  const cutoff = dayjs().subtract(config.timings.liveCheckAfterHours, 'hour').toDate();
  const due = await Submission.find({
    liveStatus: 'unchecked',
    createdAt: { $lte: cutoff },
    liveCheckAttempts: { $lt: 3 },
  }).limit(50);

  let n = 0;
  for (const s of due) {
    await LiveCheckService.checkSubmission(s._id);
    n++;
    await sleep(SLEEP_MS);
  }
  if (n) logger.info({ n }, 'live-status checks ran');
}

module.exports = { run };
