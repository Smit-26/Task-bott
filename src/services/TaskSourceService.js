const { getSheets } = require('../sheets/client');
const { bulkInputTabName, BULK_INPUT_HEADERS } = require('../sheets/tabs');
const config = require('../config');
const TaskService = require('./TaskService');
const broadcast = require('./BroadcastService');
const mirror = require('./TaskMirrorService');
const logger = require('../utils/logger');

const INPUT_COLS = BULK_INPUT_HEADERS.length; // 13

// Convert `===` separator lines to `---` so existing parseContents() handles them.
function normalizeContents(raw) {
  return String(raw || '').replace(/^[ \t]*=+[ \t]*$/gm, '---');
}

function parseRow(row, sheetRow) {
  const [
    type, mega, subreddit, redditUrl, instructions,
    totalSlotsStr, payOverrideStr, releaseAtStr, claimTimeoutStr,
    contents, /* status */, /* taskCode */, /* importedAt */
  ] = row;

  const t = String(type || '').toLowerCase().trim();
  if (!['post', 'comment', 'reply'].includes(t)) throw new Error('invalid type');

  const isMega = /^y(es)?$/i.test(String(mega || '').trim());
  const sub = String(subreddit || '').trim().replace(/^r\//i, '');
  if (!sub) throw new Error('subreddit required');
  const url = String(redditUrl || '').trim();
  if (!url) throw new Error('redditUrl required');

  const totalSlots = parseInt(totalSlotsStr, 10);
  if (!Number.isFinite(totalSlots) || totalSlots < 1) throw new Error('totalSlots invalid');

  const payOverride = (payOverrideStr ?? '').toString().trim()
    ? Number(payOverrideStr)
    : null;
  if (payOverride != null && !Number.isFinite(payOverride)) throw new Error('payOverride invalid');

  const claimTimeoutMinutes = (claimTimeoutStr ?? '').toString().trim()
    ? parseInt(claimTimeoutStr, 10)
    : null;
  if (claimTimeoutMinutes != null && (!Number.isFinite(claimTimeoutMinutes) || claimTimeoutMinutes < 1)) {
    throw new Error('claimTimeoutMinutes invalid');
  }

  let releaseAt = null;
  const rel = String(releaseAtStr || '').trim().toLowerCase();
  if (rel && rel !== 'now') {
    const parsed = new Date(releaseAtStr);
    if (Number.isNaN(parsed.getTime())) throw new Error('releaseAt invalid ISO date');
    if (parsed.getTime() < Date.now()) throw new Error('releaseAt is in the past');
    releaseAt = parsed;
  }

  return {
    params: {
      type: t,
      mega: isMega,
      subreddit: sub,
      redditUrl: url,
      instructions: String(instructions || ''),
      expiresAt: null, // open-ended; per-claim deadlines still apply
      totalSlots,
      payOverride,
      contentsRaw: normalizeContents(contents),
      restrictRecentSubreddit: true,
    },
    claimTimeoutMinutes,
    releaseAt,
    sheetRow,
  };
}

async function writeStatus(sheetRow, status, taskCode) {
  const sheets = getSheets();
  if (!sheets) return;
  const tab = bulkInputTabName();
  const importedAt = new Date().toISOString();
  await sheets.spreadsheets.values.update({
    spreadsheetId: config.sheets.sheetId,
    range: `${tab}!K${sheetRow}:M${sheetRow}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[status, taskCode || '', importedAt]] },
  });
}

async function importPending({ moderatorId, client }) {
  const sheets = getSheets();
  if (!sheets) throw new Error('Sheets not connected.');
  const tab = bulkInputTabName();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.sheets.sheetId,
    range: `${tab}!A2:M`,
  });
  const rows = res.data.values || [];

  let imported = 0;
  let scheduled = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const sheetRow = i + 2;
    const row = rows[i];
    while (row.length < INPUT_COLS) row.push('');
    const status = String(row[10] || '').trim(); // status column index = 10 (K)
    if (status) continue;

    try {
      const parsed = parseRow(row, sheetRow);
      const task = await TaskService.createTask(parsed.params, moderatorId);

      task.sourceSheetRow = sheetRow;
      if (parsed.claimTimeoutMinutes != null) {
        task.claimTimeoutMinutes = parsed.claimTimeoutMinutes;
      }

      if (parsed.releaseAt) {
        task.status = 'scheduled';
        task.releaseAt = parsed.releaseAt;
        await task.save();
        await mirror.upsertTaskRow(task).catch(() => {});
        await writeStatus(sheetRow, 'scheduled', task.taskCode);
        scheduled++;
      } else {
        await task.save();
        await broadcast.broadcast(client, task);
        await mirror.upsertTaskRow(task).catch(() => {});
        await writeStatus(sheetRow, 'imported', task.taskCode);
        imported++;
      }
    } catch (err) {
      logger.warn({ err, sheetRow }, 'import row failed');
      errors.push({ row: sheetRow, msg: err.message });
      await writeStatus(sheetRow, `error: ${err.message}`.slice(0, 200), '').catch(() => {});
    }
  }

  return { imported, scheduled, errors };
}

module.exports = { importPending };
