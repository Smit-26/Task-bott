const dayjs = require('dayjs');
const { Task, TaskContent, Claim, RedditAccount, User, Campaign } = require('../models');
const config = require('../config');
const { taskCode } = require('../utils/ids');
const { isRedditUrl } = require('../utils/redditUrl');
const { parseContents } = require('../utils/parseContents');
const audit = require('./AuditService');
const mirror = require('./TaskMirrorService');
const broadcast = require('./BroadcastService');

function resolveClaimMinutes(task) {
  return (
    task.claimTimeoutMinutes
    ?? config.timings.claimExpiry[task.type]
    ?? config.timings.claimExpiryMinutes
  );
}

async function mirrorById(taskId) {
  const fresh = await Task.findById(taskId);
  if (fresh) await mirror.upsertTaskRow(fresh).catch(() => {});
}

// ---------- Create ----------

async function createTask(params, moderatorId) {
  const {
    type, mega, subreddit, redditUrl, instructions,
    expiresAt, totalSlots, payOverride, contentsRaw,
    restrictRecentSubreddit,
  } = params;

  if (!Task.TYPES.includes(type)) throw new Error('Invalid task type.');
  if (!isRedditUrl(redditUrl)) throw new Error('Reddit target URL invalid.');
  if (!subreddit || !/^[a-z0-9_]{2,30}$/i.test(subreddit)) throw new Error('Invalid subreddit.');
  if (!Number.isInteger(totalSlots) || totalSlots < 1) throw new Error('totalSlots must be >=1.');
  if (expiresAt && dayjs(expiresAt).isBefore(dayjs())) throw new Error('expiresAt must be in the future.');

  const items = parseContents(contentsRaw, { mega });
  if (mega) {
    if (items.length !== totalSlots) throw new Error(`Mega task needs exactly ${totalSlots} content entries (got ${items.length}).`);
  } else {
    if (items.length !== 1) throw new Error('Single task needs exactly 1 content entry.');
    if (totalSlots !== 1) throw new Error('Single task totalSlots must be 1.');
  }

  const task = await Task.create({
    taskCode: taskCode(),
    type, mega: !!mega,
    subreddit: subreddit.toLowerCase(),
    redditUrl,
    instructions: instructions || '',
    totalSlots,
    payOverride: payOverride ?? null,
    expiresAt: expiresAt || null,
    createdBy: moderatorId,
    restrictRecentSubreddit: !!restrictRecentSubreddit,
    campaignId: params.campaignId || null,
    campaignRole: params.campaignRole || null,
    commentSlotIndex: Number.isInteger(params.commentSlotIndex) ? params.commentSlotIndex : null,
  });

  await TaskContent.insertMany(items.map((body, i) => ({ taskId: task._id, index: i, body })));

  await audit.log({ actor: moderatorId, action: 'task.create', target: task._id, meta: { type, mega, totalSlots } });
  await mirror.upsertTaskRow(task).catch(() => {});
  return task;
}

// Build a Task without broadcasting (for scheduled releases). Same validation as createTask,
// but caller controls status + releaseAt and we do not broadcast here.
async function createScheduledTask(params, moderatorId) {
  const task = await createTask(params, moderatorId);
  if (params.releaseAt && dayjs(params.releaseAt).isAfter(dayjs())) {
    task.status = 'scheduled';
    task.releaseAt = params.releaseAt;
    await task.save();
    await mirror.upsertTaskRow(task).catch(() => {});
  }
  return task;
}

// Cron entry: broadcast a scheduled task whose releaseAt has passed.
async function releaseScheduled(taskId, client) {
  const task = await Task.findById(taskId);
  if (!task || task.status !== 'scheduled') return null;
  task.status = 'open';
  await task.save();
  await broadcast.broadcast(client, task);
  await mirror.upsertTaskRow(task).catch(() => {});
  await audit.log({ actor: 'system', action: 'task.release_scheduled', target: task._id });
  return task;
}

// ---------- Reserve (lock slot before account pick) ----------

// Atomically reserves a slot for the user. Returns { task, content, claim }
// where claim.accountPending === true. Caller must finalizeClaim within
// config.timings.reservationSeconds or the slot auto-expires via expireClaims cron.
async function reserveSlot({ taskId, discordId }) {
  const task = await Task.findById(taskId);
  if (!task) throw new Error('Task not found.');
  if (task.status !== 'open') throw new Error('Task no longer open.');
  if (task.expiresAt && dayjs().isAfter(task.expiresAt)) throw new Error('Task expired.');

  const user = await User.findOne({ discordId });
  if (!user || !user.ticketChannelId) {
    throw new Error('Register your ticket first: run `/set-ticket` inside your ticket channel.');
  }

  // Already-claimed-by-user guard (any active claim — including pending reservation)
  const existing = await Claim.findOne({ taskId, discordId, status: 'active' });
  if (existing) throw new Error('You already have an active claim on this task.');

  // Atomically pick an available content row.
  const content = await TaskContent.findOneAndUpdate(
    { taskId, status: 'available' },
    { $set: { status: 'assigned', assignedTo: discordId, assignedAt: new Date() } },
    { sort: { index: 1 }, new: true }
  );
  if (!content) throw new Error('No slots left.');

  // Bump task counter.
  const updated = await Task.findOneAndUpdate(
    { _id: taskId, claimedCount: { $lt: task.totalSlots } },
    { $inc: { claimedCount: 1 } },
    { new: true }
  );
  if (!updated) {
    await TaskContent.updateOne({ _id: content._id }, { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null, claimId: null }, $unset: { assignedAt: 1 } });
    throw new Error('No slots left.');
  }

  // Pending claim — short deadline; auto-expires if user doesn't pick an account.
  const pendingDeadline = new Date(Date.now() + (config.timings.reservationSeconds || 90) * 1000);
  let claim;
  try {
    claim = await Claim.create({
      taskId, contentId: content._id, discordId,
      redditUsername: null,
      accountPending: true,
      deadline: pendingDeadline,
    });
  } catch (err) {
    await TaskContent.updateOne({ _id: content._id }, { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null }, $unset: { assignedAt: 1 } });
    await Task.updateOne({ _id: taskId }, { $inc: { claimedCount: -1 } });
    throw err;
  }
  await TaskContent.updateOne({ _id: content._id }, { $set: { claimId: claim._id } });

  await audit.log({ actor: discordId, action: 'task.reserve', target: task._id, meta: { contentIndex: content.index } });
  await mirror.upsertTaskRow(updated).catch(() => {});
  return { task: updated, content, claim };
}

// Cancel a pending reservation — slot returns to pool, counter rolled back.
async function cancelReservation(claimId, discordId) {
  const claim = await Claim.findOne({ _id: claimId, discordId, accountPending: true, status: 'active' });
  if (!claim) return null;
  claim.status = 'cancelled';
  await claim.save();
  await TaskContent.updateOne(
    { _id: claim.contentId },
    { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null, claimId: null }, $unset: { assignedAt: 1 } }
  );
  await Task.updateOne({ _id: claim.taskId }, { $inc: { claimedCount: -1 } });
  await audit.log({ actor: discordId, action: 'task.reserve.cancel', target: claim.taskId });
  await mirrorById(claim.taskId);
  return claim;
}

// Finalize a pending reservation by attaching a Reddit account.
// All account-uniqueness + campaign-spacing checks happen here.
async function finalizeClaim({ claimId, discordId, redditUsername }) {
  const claim = await Claim.findOne({ _id: claimId, discordId, accountPending: true, status: 'active' });
  if (!claim) throw new Error('Reservation expired or not found.');
  const task = await Task.findById(claim.taskId);
  if (!task) {
    await cancelReservation(claim._id, discordId).catch(() => {});
    throw new Error('Task no longer exists.');
  }
  if (task.expiresAt && dayjs().isAfter(task.expiresAt)) {
    await cancelReservation(claim._id, discordId).catch(() => {});
    throw new Error('Task expired.');
  }

  const lower = redditUsername.toLowerCase();
  const acc = await RedditAccount.findOne({ redditUsername: lower, discordId, active: true });
  if (!acc) throw new Error('That Reddit account is not registered to you.');
  if (acc.verificationStatus !== 'approved') {
    throw new Error('That Reddit account is not yet verified. Run `/verify-account` in your ticket.');
  }

  // Per-post-URL uniqueness: same account cannot be used on any task targeting same Reddit URL.
  // Covers same-task duplicate, campaign comments on same post, and OP-replying-with-own-account.
  const sameUrlTasks = await Task.find({ redditUrl: task.redditUrl }).select('_id').lean();
  const sameUrlIds = sameUrlTasks.map((t) => t._id);
  const usedOnPost = await Claim.findOne({
    taskId: { $in: sameUrlIds },
    redditUsername: lower,
    accountPending: { $ne: true },
    status: { $in: ['active', 'submitted'] },
    _id: { $ne: claim._id },
  });
  if (usedOnPost) throw new Error(`Account u/${lower} already used on this Reddit post.`);

  if (task.campaignId && task.campaignRole === 'comment') {
    const camp = await Campaign.findById(task.campaignId);
    if (camp?.lastCommentSubmittedAt && camp.commentIntervalMinutes > 0) {
      const unlock = dayjs(camp.lastCommentSubmittedAt).add(camp.commentIntervalMinutes, 'minute');
      if (dayjs().isBefore(unlock)) {
        throw new Error(`Next comment unlocks <t:${Math.floor(unlock.valueOf() / 1000)}:R> (campaign spacing).`);
      }
    }
  }

  // Flip pending → real claim. Promote deadline to per-type window.
  const realDeadline = dayjs().add(resolveClaimMinutes(task), 'minute').toDate();
  claim.redditUsername = lower;
  claim.accountPending = false;
  claim.deadline = realDeadline;
  await claim.save();

  const content = await TaskContent.findOneAndUpdate(
    { _id: claim.contentId },
    { $set: { assignedRedditAccount: lower } },
    { new: true }
  );

  await audit.log({ actor: discordId, action: 'task.claim', target: task._id, meta: { contentIndex: content?.index, redditUsername: lower } });
  await mirror.upsertTaskRow(task).catch(() => {});
  return { task, content, claim };
}

// Backwards-compat convenience: reserve + finalize in one shot.
async function claim(params) {
  const { task, content, claim: pending } = await reserveSlot({ taskId: params.taskId, discordId: params.discordId });
  try {
    return await finalizeClaim({ claimId: pending._id, discordId: params.discordId, redditUsername: params.redditUsername });
  } catch (err) {
    await cancelReservation(pending._id, params.discordId).catch(() => {});
    throw err;
  }
}

// Deprecated — kept as a no-op for backwards compatibility.
// Announce + auto-expire is now driven from the claimAccount interaction.
async function maybeDeleteBroadcast() { /* no-op */ }

// ---------- Decline ----------

async function decline({ claimId, discordId, reason }) {
  const claim = await Claim.findOne({ _id: claimId, discordId, status: 'active' });
  if (!claim) throw new Error('No active claim.');

  claim.status = 'declined';
  claim.declineReason = reason || 'No reason given.';
  await claim.save();

  await TaskContent.updateOne(
    { _id: claim.contentId },
    { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null, claimId: null }, $unset: { assignedAt: 1 } }
  );
  await Task.updateOne({ _id: claim.taskId }, { $inc: { claimedCount: -1 } });

  await audit.log({ actor: discordId, action: 'task.decline', target: claim.taskId, meta: { reason: claim.declineReason } });
  await mirrorById(claim.taskId);
  return claim;
}

// ---------- Expire single claim (used by job) ----------

async function expireClaim(claimId) {
  const claim = await Claim.findOne({ _id: claimId, status: 'active' });
  if (!claim) return null;
  claim.status = 'expired';
  await claim.save();
  await TaskContent.updateOne(
    { _id: claim.contentId },
    { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null, claimId: null }, $unset: { assignedAt: 1 } }
  );
  await Task.updateOne({ _id: claim.taskId }, { $inc: { claimedCount: -1 } });
  await audit.log({ actor: 'system', action: 'claim.expire', target: claim._id });
  await mirrorById(claim.taskId);
  return claim;
}

// ---------- Force expire whole task ----------

async function forceExpireTask(taskId, actorId) {
  const task = await Task.findById(taskId);
  if (!task) throw new Error('Task not found.');
  task.status = 'expired';
  await task.save();
  const active = await Claim.find({ taskId, status: 'active' });
  for (const c of active) await expireClaim(c._id);
  await audit.log({ actor: actorId, action: 'task.force_expire', target: task._id });
  await mirror.upsertTaskRow(task).catch(() => {});
  return task;
}

// ---------- Close (no new claims, keep active claims valid) ----------

async function closeTask(taskId, actorId) {
  const task = await Task.findById(taskId);
  if (!task) throw new Error('Task not found.');
  if (task.status !== 'open') return task;
  task.status = 'closed';
  await task.save();
  await audit.log({ actor: actorId, action: 'task.close', target: task._id });
  await mirror.upsertTaskRow(task).catch(() => {});
  return task;
}

// ---------- Reassign slot ----------

async function reassignSlot({ taskId, contentIndex, actorId }) {
  const content = await TaskContent.findOne({ taskId, index: contentIndex });
  if (!content) throw new Error('Content not found.');
  if (content.status === 'submitted') throw new Error('Already submitted — cannot reassign.');
  if (content.claimId) {
    await Claim.updateOne({ _id: content.claimId, status: 'active' }, { $set: { status: 'cancelled' } });
  }
  content.status = 'available'; content.assignedTo = null; content.assignedRedditAccount = null; content.claimId = null; content.assignedAt = undefined;
  await content.save();
  await Task.updateOne({ _id: taskId, claimedCount: { $gt: 0 } }, { $inc: { claimedCount: -1 } });
  await audit.log({ actor: actorId, action: 'task.reassign_slot', target: taskId, meta: { contentIndex } });
  await mirrorById(taskId);
}

module.exports = {
  createTask, createScheduledTask,
  reserveSlot, cancelReservation, finalizeClaim, claim,
  decline, expireClaim,
  forceExpireTask, closeTask, reassignSlot, releaseScheduled,
  maybeDeleteBroadcast,
};
