const PQueue = require('p-queue').default;
const { getSheets, getHeader } = require('../sheets/client');
const { Submission } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

// Serialize sheet ops to avoid races; bounded concurrency = 1.
const queue = new PQueue({ concurrency: 1 });
const retryBuf = []; // submissionIds to retry

async function appendSubmission(submission, task, claim) {
  const sheets = getSheets();
  if (!sheets) return;

  await queue.add(async () => {
    try {
      const row = [
        task.taskCode,
        task.type,
        task.mega ? task.taskCode : '',
        task.subreddit,
        task.redditUrl,
        // assigned content snippet (Sheets cell max 50000 chars; truncate just in case)
        (await getAssignedContentSnippet(submission.contentId)).slice(0, 5000),
        '', // discord username filled by caller via cache if available
        submission.discordId,
        submission.redditUsername,
        submission.submissionUrl,
        new Date(submission.createdAt).toISOString(),
        submission.status,
        submission.liveStatus,
        submission.paymentStatus,
        submission.payAmount,
        submission.moderatorNotes || '',
      ];
      const res = await sheets.spreadsheets.values.append({
        spreadsheetId: config.sheets.sheetId,
        range: `${config.sheets.tab}!A:P`,
        valueInputOption: 'USER_ENTERED',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [row] },
      });
      // Parse updated range to get row number
      const updated = res.data.updates?.updatedRange || '';
      const m = updated.match(/!A(\d+):/);
      const rowNumber = m ? parseInt(m[1], 10) : null;
      if (rowNumber) {
        await Submission.updateOne({ _id: submission._id }, { $set: { sheetRow: rowNumber, sheetSynced: true } });
      } else {
        await Submission.updateOne({ _id: submission._id }, { $set: { sheetSynced: true } });
      }
    } catch (err) {
      logger.error({ err, submissionId: submission._id }, 'sheet append failed; queued for retry');
      retryBuf.push(String(submission._id));
    }
  });
}

async function getAssignedContentSnippet(contentId) {
  const { TaskContent } = require('../models');
  const c = await TaskContent.findById(contentId).lean();
  return c?.body || '';
}

async function updateLiveStatus(rowNumber, liveStatus) {
  const sheets = getSheets();
  if (!sheets || !rowNumber) return;
  await queue.add(async () => {
    await sheets.spreadsheets.values.update({
      spreadsheetId: config.sheets.sheetId,
      range: `${config.sheets.tab}!M${rowNumber}`, // Live Status column
      valueInputOption: 'RAW',
      requestBody: { values: [[liveStatus]] },
    });
  });
}

async function flushRetries() {
  if (!retryBuf.length) return;
  const ids = retryBuf.splice(0);
  for (const id of ids) {
    const sub = await Submission.findById(id);
    if (!sub || sub.sheetSynced) continue;
    const { Task, Claim } = require('../models');
    const task = await Task.findById(sub.taskId);
    const claim = await Claim.findById(sub.claimId);
    if (task && claim) await appendSubmission(sub, task, claim);
  }
}

module.exports = { appendSubmission, updateLiveStatus, flushRetries, getHeader };
