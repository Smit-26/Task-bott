const crypto = require('crypto');
const dayjs = require('dayjs');
const { Campaign, Task, Claim } = require('../models');
const config = require('../config');
const audit = require('./AuditService');
const TaskService = require('./TaskService');

function campaignCode() {
  return 'CMP-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

async function createCampaign({
  subreddit, postUrl, commentIntervalMinutes, createdBy, sourceSheetRow,
}) {
  if (!subreddit) throw new Error('subreddit required');
  return Campaign.create({
    campaignCode: campaignCode(),
    subreddit: subreddit.toLowerCase(),
    postUrl: postUrl || null,
    commentIntervalMinutes: Number.isFinite(commentIntervalMinutes)
      ? commentIntervalMinutes
      : config.campaigns.defaultCommentIntervalMinutes,
    createdBy,
    sourceSheetRow: sourceSheetRow || null,
  });
}

// Reddit usernames (lowercase) already used by a discordId anywhere in this campaign.
async function usedAccountsInCampaign(campaignId, discordId) {
  const tasks = await Task.find({ campaignId }).select('_id').lean();
  const ids = tasks.map((t) => t._id);
  if (!ids.length) return new Set();
  const rows = await Claim.find({
    taskId: { $in: ids },
    discordId,
    status: { $in: ['active', 'submitted'] },
  }).distinct('redditUsername');
  return new Set(rows);
}

async function nextEligibleCommentTime(campaignId) {
  const camp = await Campaign.findById(campaignId);
  if (!camp || !camp.lastCommentSubmittedAt) return null;
  return dayjs(camp.lastCommentSubmittedAt).add(camp.commentIntervalMinutes, 'minute').toDate();
}

async function recordCommentSubmission(campaignId, when = new Date(), submittedTask = null) {
  if (!campaignId) return null;
  const camp = await Campaign.findByIdAndUpdate(
    campaignId,
    { $set: { lastCommentSubmittedAt: when } },
    { new: true }
  );
  if (!camp || !submittedTask) return camp;

  // Chain advance: when comment K submits, set the next waiting comment slot's releaseAt
  // to (now + interval). Cron's releaseScheduled job will broadcast it at that time.
  // Only acts on the next slot that is still 'scheduled' with releaseAt === null.
  const currentIdx = Number.isInteger(submittedTask.commentSlotIndex)
    ? submittedTask.commentSlotIndex
    : -1;
  if (currentIdx < 0) return camp;
  const intervalMs = (camp.commentIntervalMinutes || 0) * 60_000;
  const releaseAt = new Date(when.getTime() + intervalMs);

  await Task.updateOne(
    {
      campaignId,
      campaignRole: 'comment',
      commentSlotIndex: currentIdx + 1,
      status: 'scheduled',
      releaseAt: null,
    },
    { $set: { releaseAt } }
  ).catch(() => {});

  return camp;
}

async function setPostUrl(campaignId, url) {
  if (!campaignId) return null;
  return Campaign.findByIdAndUpdate(campaignId, { $set: { postUrl: url } }, { new: true });
}

// Check whether all post + comment tasks in a campaign have been fully submitted.
// If yes, flip campaign to 'completed' and post an announcement in the bot tasks channel.
// Announcement is comment-count only — no payment amounts.
async function maybeCompleteCampaign(campaignId, client) {
  if (!campaignId) return null;
  const camp = await Campaign.findById(campaignId);
  if (!camp || camp.status !== 'active') return null;

  const tasks = await Task.find({ campaignId }).lean();
  if (!tasks.length) return null;

  const postTask = tasks.find((t) => t.campaignRole === 'post') || null;
  const commentTasks = tasks.filter((t) => t.campaignRole === 'comment');

  const commentsSubmitted = commentTasks.reduce((a, t) => a + (t.submittedCount || 0), 0);
  const commentsTotal = commentTasks.reduce((a, t) => a + (t.totalSlots || 0), 0);
  const postDone = !postTask || (postTask.submittedCount || 0) >= (postTask.totalSlots || 0);

  if (!postDone) return camp;
  if (commentsTotal === 0 || commentsSubmitted < commentsTotal) return camp;

  camp.status = 'completed';
  await camp.save();

  if (client && config.discord.taskChannelId) {
    try {
      const ch = await client.channels.fetch(config.discord.taskChannelId).catch(() => null);
      if (ch) {
        const postLine = postTask ? ' + post' : '';
        await ch.send({
          content:
            `🎉 Campaign **${camp.campaignCode}** complete on **r/${camp.subreddit}** — ` +
            `${commentsSubmitted} / ${commentsTotal} comments submitted${postLine}.`,
        }).catch(() => {});
      }
    } catch (_) { /* best-effort */ }
  }

  await audit.log({ actor: 'system', action: 'campaign.complete', target: camp._id, meta: { commentsSubmitted, commentsTotal } });
  return camp;
}

async function cancelCampaign(campaignCodeOrId, actorId) {
  const query = typeof campaignCodeOrId === 'string' && campaignCodeOrId.startsWith('CMP-')
    ? { campaignCode: campaignCodeOrId }
    : { _id: campaignCodeOrId };
  const camp = await Campaign.findOne(query);
  if (!camp) throw new Error('Campaign not found.');
  camp.status = 'cancelled';
  await camp.save();

  const tasks = await Task.find({ campaignId: camp._id, status: { $nin: ['expired', 'completed', 'deleted'] } });
  for (const t of tasks) {
    await TaskService.forceExpireTask(t._id, actorId).catch(() => {});
  }
  await audit.log({ actor: actorId, action: 'campaign.cancel', target: camp._id });
  return camp;
}

module.exports = {
  createCampaign,
  usedAccountsInCampaign,
  nextEligibleCommentTime,
  recordCommentSubmission,
  setPostUrl,
  maybeCompleteCampaign,
  cancelCampaign,
  campaignCode,
};
