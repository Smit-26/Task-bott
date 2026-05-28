const { RedditAccount } = require('../models');
const { isRedditUrl } = require('../utils/redditUrl');
const audit = require('./AuditService');

function sanitizeUsername(input) {
  const u = String(input || '').replace(/^u\//i, '').toLowerCase().trim();
  if (!/^[a-z0-9_-]{3,20}$/.test(u)) throw new Error('Invalid Reddit username.');
  return u;
}

// Submit a verification request. Caller must already have a registered ticket.
// Returns the RedditAccount document (status='pending'). Throws on conflict.
async function submitVerification({ discordId, redditUsername, profileUrl, cqsPostUrl }) {
  const u = sanitizeUsername(redditUsername);
  if (!isRedditUrl(profileUrl)) throw new Error('Profile URL must be a reddit.com link.');
  if (!isRedditUrl(cqsPostUrl)) throw new Error('CQS post URL must be a reddit.com link.');

  const existing = await RedditAccount.findOne({ redditUsername: u });
  if (existing) {
    if (existing.discordId !== discordId) {
      throw new Error('That Reddit account is claimed by another user.');
    }
    if (existing.verificationStatus === 'approved') {
      throw new Error('That account is already verified.');
    }
    if (existing.verificationStatus === 'pending') {
      throw new Error('Review already pending for that account.');
    }
    // rejected or unverified -> allow re-submit
    existing.verificationStatus = 'pending';
    existing.profileUrl = profileUrl;
    existing.cqsPostUrl = cqsPostUrl;
    existing.submittedAt = new Date();
    existing.rejectionReason = null;
    existing.reviewedAt = null;
    existing.reviewedBy = null;
    existing.reviewMessageId = null;
    existing.reviewChannelId = null;
    existing.active = true;
    await existing.save();
    await audit.log({ actor: discordId, action: 'account.verify_submit', target: existing._id, meta: { redditUsername: u } });
    return existing;
  }

  const created = await RedditAccount.create({
    discordId,
    redditUsername: u,
    profileUrl,
    cqsPostUrl,
    submittedAt: new Date(),
    verificationStatus: 'pending',
    active: true,
  });
  await audit.log({ actor: discordId, action: 'account.verify_submit', target: created._id, meta: { redditUsername: u } });
  return created;
}

async function attachReviewMessage(accountId, channelId, messageId) {
  await RedditAccount.updateOne(
    { _id: accountId },
    { $set: { reviewChannelId: channelId, reviewMessageId: messageId } }
  );
}

async function approve({ accountId, moderatorId }) {
  const acc = await RedditAccount.findById(accountId);
  if (!acc) throw new Error('Account not found.');
  if (acc.verificationStatus !== 'pending') throw new Error('This request is no longer pending.');
  acc.verificationStatus = 'approved';
  acc.reviewedAt = new Date();
  acc.reviewedBy = moderatorId;
  acc.rejectionReason = null;
  await acc.save();
  await audit.log({ actor: moderatorId, action: 'account.verify_approve', target: acc._id });
  return acc;
}

async function reject({ accountId, moderatorId, reason }) {
  const acc = await RedditAccount.findById(accountId);
  if (!acc) throw new Error('Account not found.');
  if (acc.verificationStatus !== 'pending') throw new Error('This request is no longer pending.');
  acc.verificationStatus = 'rejected';
  acc.reviewedAt = new Date();
  acc.reviewedBy = moderatorId;
  acc.rejectionReason = reason || 'No reason given.';
  await acc.save();
  await audit.log({ actor: moderatorId, action: 'account.verify_reject', target: acc._id, meta: { reason: acc.rejectionReason } });
  return acc;
}

module.exports = { submitVerification, attachReviewMessage, approve, reject };
