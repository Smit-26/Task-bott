const PQueue = require('p-queue').default;
const { getSheets, columnLetter } = require('../sheets/client');
const { CAMPAIGNS_MIRROR_HEADERS, campaignsMirrorTabName } = require('../sheets/tabs');
const { Campaign, Task, Submission } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

const queue = new PQueue({ concurrency: 1 });

async function rowFor(campaign) {
  const tasks = await Task.find({ campaignId: campaign._id }).lean();
  const postTask = tasks.find((t) => t.campaignRole === 'post') || null;
  const commentTasks = tasks
    .filter((t) => t.campaignRole === 'comment')
    .sort((a, b) => (a.commentSlotIndex || 0) - (b.commentSlotIndex || 0));

  let postSubmittedAt = '';
  if (postTask) {
    const sub = await Submission.findOne({ taskId: postTask._id }).sort({ createdAt: 1 }).lean();
    if (sub) postSubmittedAt = new Date(sub.createdAt).toISOString();
  }

  const broadcastLinks = tasks
    .filter((t) => t.broadcastChannelId && t.broadcastMessageId && config.discord.guildId)
    .map((t) => `https://discord.com/channels/${config.discord.guildId}/${t.broadcastChannelId}/${t.broadcastMessageId}`)
    .join(', ');

  const commentsSubmittedCount = commentTasks.reduce((acc, t) => acc + (t.submittedCount || 0), 0);
  const commentsTotalSlots = commentTasks.reduce((acc, t) => acc + (t.totalSlots || 0), 0);

  return [
    campaign.campaignCode,
    campaign.subreddit,
    campaign.status,
    campaign.commentIntervalMinutes,
    postTask?.taskCode || '',
    postTask?.status || '',
    postSubmittedAt,
    campaign.postUrl || '',
    commentTasks.map((t) => t.taskCode).join(', '),
    commentsSubmittedCount,
    commentsTotalSlots,
    campaign.createdAt ? new Date(campaign.createdAt).toISOString() : '',
    broadcastLinks,
  ];
}

async function upsertCampaignRow(campaignOrId) {
  const sheets = getSheets();
  if (!sheets) return;
  const campaign = campaignOrId?.campaignCode
    ? campaignOrId
    : await Campaign.findById(campaignOrId);
  if (!campaign) return;

  const tab = campaignsMirrorTabName();
  const lastCol = columnLetter(CAMPAIGNS_MIRROR_HEADERS.length);
  const values = [await rowFor(campaign)];

  await queue.add(async () => {
    try {
      if (campaign.mirrorSheetRow) {
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.sheets.sheetId,
          range: `${tab}!A${campaign.mirrorSheetRow}:${lastCol}${campaign.mirrorSheetRow}`,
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
        await Campaign.updateOne({ _id: campaign._id }, { $set: { mirrorSheetRow: rowNumber } });
      }
    } catch (err) {
      logger.warn({ err, campaignCode: campaign.campaignCode }, 'campaign mirror upsert failed');
    }
  });
}

module.exports = { upsertCampaignRow };
