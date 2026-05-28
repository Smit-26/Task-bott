const PQueue = require('p-queue').default;
const { getSheets, columnLetter } = require('../sheets/client');
const { TASKS_MIRROR_HEADERS, tasksMirrorTabName } = require('../sheets/tabs');
const { Task, Campaign } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

// Serialize Tasks-tab writes; concurrency 1 keeps the picture coherent.
const queue = new PQueue({ concurrency: 1 });

async function rowFor(task) {
  const link = (task.broadcastChannelId && task.broadcastMessageId && config.discord.guildId)
    ? `https://discord.com/channels/${config.discord.guildId}/${task.broadcastChannelId}/${task.broadcastMessageId}`
    : '';
  let campaignCode = '';
  if (task.campaignId) {
    const camp = await Campaign.findById(task.campaignId).select('campaignCode').lean();
    if (camp) campaignCode = camp.campaignCode;
  }
  return [
    task.taskCode,
    task.type,
    task.mega ? 'Y' : '',
    task.subreddit,
    task.redditUrl,
    task.status,
    task.totalSlots,
    task.claimedCount,
    task.submittedCount,
    task.createdAt ? new Date(task.createdAt).toISOString() : '',
    task.releaseAt ? new Date(task.releaseAt).toISOString() : '',
    task.expiresAt ? new Date(task.expiresAt).toISOString() : '',
    link,
    campaignCode,
    task.campaignRole || '',
  ];
}

// Upsert: if task.mirrorSheetRow exists, in-place update; else append + persist row number.
async function upsertTaskRow(task) {
  const sheets = getSheets();
  if (!sheets) return;
  const tab = tasksMirrorTabName();
  const lastCol = columnLetter(TASKS_MIRROR_HEADERS.length);
  const values = [await rowFor(task)];

  await queue.add(async () => {
    try {
      if (task.mirrorSheetRow) {
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.sheets.sheetId,
          range: `${tab}!A${task.mirrorSheetRow}:${lastCol}${task.mirrorSheetRow}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values },
        });
        return;
      }
      const res = await sheets.spreadsheets.values.append({
        spreadsheetId: config.sheets.sheetId,
        range: `${tab}!A:${lastCol}`,
        valueInputOption: 'USER_ENTERED',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values },
      });
      const updated = res.data.updates?.updatedRange || '';
      const m = updated.match(/!A(\d+):/);
      const rowNumber = m ? parseInt(m[1], 10) : null;
      if (rowNumber) {
        await Task.updateOne({ _id: task._id }, { $set: { mirrorSheetRow: rowNumber } });
      }
    } catch (err) {
      logger.warn({ err, taskCode: task.taskCode }, 'task mirror upsert failed');
    }
  });
}

module.exports = { upsertTaskRow };
