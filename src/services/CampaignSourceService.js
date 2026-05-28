const { getSheets } = require('../sheets/client');
const { campaignsInputTabName, CAMPAIGNS_INPUT_HEADERS } = require('../sheets/tabs');
const config = require('../config');
const TaskService = require('./TaskService');
const CampaignService = require('./CampaignService');
const CampaignMirrorService = require('./CampaignMirrorService');
const broadcast = require('./BroadcastService');
const mirror = require('./TaskMirrorService');
const logger = require('../utils/logger');
const { isRedditUrl } = require('../utils/redditUrl');

const INPUT_COLS = CAMPAIGNS_INPUT_HEADERS.length; // 14

// Split a contents cell on lines matching `^=+\s*$` into N blocks.
function splitContents(raw) {
  const txt = String(raw || '');
  if (!txt.trim()) return [];
  return txt
    .split(/\r?\n/)
    .reduce((acc, line) => {
      if (/^[ \t]*=+[ \t]*$/.test(line)) {
        acc.push([]);
      } else {
        if (!acc.length) acc.push([]);
        acc[acc.length - 1].push(line);
      }
      return acc;
    }, [])
    .map((lines) => lines.join('\n').trim())
    .filter((s) => s.length > 0);
}

function parseRow(row, sheetRow) {
  const [
    subreddit, postUrl, postInstructions, postPayOverrideStr,
    commentCountStr, commentInstructions, commentPayOverrideStr, commentIntervalStr,
    commentContents, releaseAtStr,
  ] = row;

  const sub = String(subreddit || '').trim().replace(/^r\//i, '');
  if (!sub) throw new Error('subreddit required');

  const postUrlClean = String(postUrl || '').trim();
  if (postUrlClean && !isRedditUrl(postUrlClean)) throw new Error('postUrl invalid');

  const commentCount = parseInt(commentCountStr, 10);
  if (!Number.isFinite(commentCount) || commentCount < 1) throw new Error('commentCount invalid');

  const postPayOverride = (postPayOverrideStr ?? '').toString().trim()
    ? Number(postPayOverrideStr) : null;
  if (postPayOverride != null && !Number.isFinite(postPayOverride)) throw new Error('postPayOverride invalid');

  const commentPayOverride = (commentPayOverrideStr ?? '').toString().trim()
    ? Number(commentPayOverrideStr) : null;
  if (commentPayOverride != null && !Number.isFinite(commentPayOverride)) throw new Error('commentPayOverride invalid');

  const commentIntervalMinutes = (commentIntervalStr ?? '').toString().trim()
    ? parseInt(commentIntervalStr, 10)
    : config.campaigns.defaultCommentIntervalMinutes;
  if (!Number.isFinite(commentIntervalMinutes) || commentIntervalMinutes < 0) {
    throw new Error('commentIntervalMinutes invalid');
  }

  const blocks = splitContents(commentContents);
  if (blocks.length !== commentCount) {
    throw new Error(`commentContents has ${blocks.length} blocks, expected ${commentCount}`);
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
    subreddit: sub,
    postUrl: postUrlClean || null,
    postInstructions: String(postInstructions || ''),
    postPayOverride,
    commentCount,
    commentInstructions: String(commentInstructions || ''),
    commentPayOverride,
    commentIntervalMinutes,
    commentBlocks: blocks,
    releaseAt,
    sheetRow,
  };
}

async function writeStatus(sheetRow, status, campaignCode, taskCodes) {
  const sheets = getSheets();
  if (!sheets) return;
  const tab = campaignsInputTabName();
  const importedAt = new Date().toISOString();
  await sheets.spreadsheets.values.update({
    spreadsheetId: config.sheets.sheetId,
    range: `${tab}!K${sheetRow}:N${sheetRow}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[status, campaignCode || '', taskCodes || '', importedAt]] },
  });
}

async function createCampaignTasks(parsed, campaign, moderatorId, client) {
  // Submission-paced chain release:
  //   - Post task + comment 0 broadcast at baseTime.
  //   - Comments 1..N-1 created with status='scheduled' and releaseAt=null (waiting).
  //   - On each submit, SubmissionService → CampaignService.recordCommentSubmission
  //     sets the next slot's releaseAt = submitTime + commentIntervalMinutes.
  //   - releaseScheduled cron broadcasts the slot when its releaseAt is due.
  const baseTime = parsed.releaseAt ? new Date(parsed.releaseAt) : new Date();
  const planned = []; // [{ task, releaseAt | null }]

  // 1) Post task (skip if pre-existing post URL).
  let postTask = null;
  if (!parsed.postUrl) {
    postTask = await TaskService.createTask({
      type: 'post',
      mega: false,
      subreddit: parsed.subreddit,
      redditUrl: `https://reddit.com/r/${parsed.subreddit}/`,
      instructions: parsed.postInstructions,
      expiresAt: null,
      totalSlots: 1,
      payOverride: parsed.postPayOverride,
      contentsRaw: parsed.postInstructions || '(see instructions)',
      restrictRecentSubreddit: true,
      campaignId: campaign._id,
      campaignRole: 'post',
      commentSlotIndex: null,
    }, moderatorId);
    planned.push({ task: postTask, releaseAt: baseTime });
  }

  // 2) Comment tasks (one per block, single slot each).
  for (let i = 0; i < parsed.commentBlocks.length; i++) {
    const t = await TaskService.createTask({
      type: 'comment',
      mega: false,
      subreddit: parsed.subreddit,
      redditUrl: parsed.postUrl || `https://reddit.com/r/${parsed.subreddit}/`,
      instructions: parsed.commentInstructions,
      expiresAt: null,
      totalSlots: 1,
      payOverride: parsed.commentPayOverride,
      contentsRaw: parsed.commentBlocks[i],
      restrictRecentSubreddit: true,
      campaignId: campaign._id,
      campaignRole: 'comment',
      commentSlotIndex: i,
    }, moderatorId);
    // Slot 0 releases at baseTime. Slots 1..N-1 wait for the chain (releaseAt=null).
    planned.push({ task: t, releaseAt: i === 0 ? baseTime : null });
  }

  // 3) Broadcast immediately if releaseAt <= now, else mark scheduled.
  //    releaseAt = null → scheduled forever until chain advance sets a real date.
  const now = Date.now();
  for (const { task: t, releaseAt: r } of planned) {
    if (r && r.getTime() <= now) {
      await broadcast.broadcast(client, t);
    } else {
      t.status = 'scheduled';
      t.releaseAt = r; // null = waiting on prior submit, Date = waits till that wall clock
      await t.save();
    }
    await mirror.upsertTaskRow(t).catch(() => {});
  }

  const allCreated = planned.map((p) => p.task);
  return { postTask, allCreated };
}

async function importPending({ moderatorId, client }) {
  const sheets = getSheets();
  if (!sheets) throw new Error('Sheets not connected.');
  const tab = campaignsInputTabName();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.sheets.sheetId,
    range: `${tab}!A2:N`,
  });
  const rows = res.data.values || [];

  let imported = 0;
  let scheduled = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const sheetRow = i + 2;
    const row = rows[i];
    while (row.length < INPUT_COLS) row.push('');
    const status = String(row[10] || '').trim(); // status col = K = index 10
    if (status) continue;

    try {
      const parsed = parseRow(row, sheetRow);
      const campaign = await CampaignService.createCampaign({
        subreddit: parsed.subreddit,
        postUrl: parsed.postUrl,
        commentIntervalMinutes: parsed.commentIntervalMinutes,
        createdBy: moderatorId,
        sourceSheetRow: sheetRow,
      });

      const { allCreated } = await createCampaignTasks(parsed, campaign, moderatorId, client);

      await CampaignMirrorService.upsertCampaignRow(campaign).catch(() => {});

      const taskCodes = allCreated.map((t) => t.taskCode).join(', ');
      await writeStatus(
        sheetRow,
        parsed.releaseAt ? 'scheduled' : 'imported',
        campaign.campaignCode,
        taskCodes
      );
      if (parsed.releaseAt) scheduled++; else imported++;
    } catch (err) {
      logger.warn({ err, sheetRow }, 'campaign import row failed');
      errors.push({ row: sheetRow, msg: err.message });
      await writeStatus(sheetRow, `error: ${err.message}`.slice(0, 200), '', '').catch(() => {});
    }
  }

  return { imported, scheduled, errors };
}

module.exports = { importPending };
