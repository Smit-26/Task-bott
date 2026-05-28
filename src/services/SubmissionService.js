const { Submission, Claim, Task, TaskContent, PaymentRecord } = require('../models');
const { isRedditUrl, normalizeRedditUrl } = require('../utils/redditUrl');
const sheets = require('./SheetsService');
const mirror = require('./TaskMirrorService');
const audit = require('./AuditService');
const CampaignService = require('./CampaignService');
const CampaignMirrorService = require('./CampaignMirrorService');
const config = require('../config');

function defaultPay(type) {
  if (type === 'post') return config.pay.post;
  if (type === 'reply') return config.pay.reply;
  return config.pay.comment;
}

async function submit({ claimId, discordId, url, notes }) {
  if (!isRedditUrl(url)) throw new Error('Submission URL is not a valid Reddit link.');
  const normalized = normalizeRedditUrl(url);
  if (!normalized) throw new Error('Could not normalize URL.');

  const claim = await Claim.findOne({ _id: claimId, discordId, status: 'active' });
  if (!claim) throw new Error('No active claim to submit.');

  const task = await Task.findById(claim.taskId);
  if (!task) throw new Error('Task missing.');

  // Anti-duplicate: same normalized URL in any prior submission (global) is rejected.
  const dupe = await Submission.findOne({ submissionUrlNormalized: normalized });
  if (dupe) throw new Error('That submission URL was already submitted.');

  const payAmount = task.payOverride ?? defaultPay(task.type);

  const submission = await Submission.create({
    taskId: task._id,
    claimId: claim._id,
    contentId: claim.contentId,
    discordId,
    redditUsername: claim.redditUsername,
    submissionUrl: url,
    submissionUrlNormalized: normalized,
    notes: notes || '',
    payAmount,
  });

  claim.status = 'submitted';
  claim.submissionId = submission._id;
  await claim.save();

  await TaskContent.updateOne({ _id: claim.contentId }, { $set: { status: 'submitted' } });
  await Task.updateOne({ _id: task._id }, { $inc: { submittedCount: 1 } });

  // Payment record (unpayable until live check)
  await PaymentRecord.create({
    discordId, redditUsername: claim.redditUsername,
    submissionId: submission._id, amount: payAmount, status: 'pending',
  });

  // Mark task completed if all slots submitted
  const fresh = await Task.findById(task._id);
  if (fresh.submittedCount >= fresh.totalSlots) {
    fresh.status = 'completed';
    await fresh.save();
  }

  await audit.log({ actor: discordId, action: 'task.submit', target: task._id, meta: { submissionId: submission._id } });

  // Sheet append (best-effort, queued for retry inside SheetsService)
  sheets.appendSubmission(submission, task, claim).catch(() => {});
  mirror.upsertTaskRow(fresh).catch(() => {});

  // Campaign hooks: advance spacing clock + chain-release next slot.
  if (task.campaignId) {
    if (task.campaignRole === 'comment') {
      await CampaignService.recordCommentSubmission(task.campaignId, submission.createdAt, task).catch(() => {});
    } else if (task.campaignRole === 'post') {
      await CampaignService.setPostUrl(task.campaignId, normalized).catch(() => {});
    }
    CampaignMirrorService.upsertCampaignRow(task.campaignId).catch(() => {});
  }

  return { submission, task: fresh };
}

module.exports = { submit, defaultPay };
