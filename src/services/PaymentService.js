const { Submission, PaymentRecord, Task } = require('../models');

// Group payable submissions (liveStatus=live, paymentStatus=pending) by user.
async function summary({ discordId } = {}) {
  const match = { liveStatus: 'live' };
  if (discordId) match.discordId = discordId;

  const subs = await Submission.find(match).populate({ path: 'taskId', select: 'type subreddit' });
  const byUser = new Map();
  for (const s of subs) {
    const key = s.discordId + '|' + s.redditUsername;
    if (!byUser.has(key)) {
      byUser.set(key, {
        discordId: s.discordId,
        redditUsername: s.redditUsername,
        post: 0, comment: 0, reply: 0,
        amount: 0,
      });
    }
    const row = byUser.get(key);
    const type = s.taskId?.type || 'comment';
    row[type] = (row[type] || 0) + 1;
    if (s.paymentStatus !== 'paid') row.amount += s.payAmount;
  }
  return Array.from(byUser.values()).sort((a, b) => b.amount - a.amount);
}

async function userEarnings(discordId) {
  const subs = await Submission.find({ discordId });
  let completed = 0, live = 0, removed = 0, pending = 0, payable = 0;
  for (const s of subs) {
    completed++;
    if (s.liveStatus === 'live') live++;
    else if (s.liveStatus === 'removed') removed++;
    else if (s.liveStatus === 'unchecked') pending++;
    if (s.liveStatus === 'live' && s.paymentStatus !== 'paid') payable += s.payAmount;
  }
  return { completed, live, removed, pending, payable };
}

async function markPaid(submissionIds, batchId) {
  await Submission.updateMany({ _id: { $in: submissionIds } }, { $set: { paymentStatus: 'paid' } });
  await PaymentRecord.updateMany(
    { submissionId: { $in: submissionIds } },
    { $set: { status: 'paid', paidAt: new Date(), payoutBatchId: batchId } }
  );
}

module.exports = { summary, userEarnings, markPaid };
