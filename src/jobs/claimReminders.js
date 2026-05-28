const { Claim, Task, User } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

async function run(client) {
  if (!client) return;
  const windowMin = config.timings.claimReminderMinutesBefore || 5;
  const now = new Date();
  const cutoff = new Date(now.getTime() + windowMin * 60 * 1000);

  // Active, real (not pending) claims whose deadline is within the next `windowMin` minutes
  // and haven't been reminded yet.
  const due = await Claim.find({
    status: 'active',
    accountPending: { $ne: true },
    reminderSent: { $ne: true },
    deadline: { $gt: now, $lte: cutoff },
  }).limit(100);

  for (const c of due) {
    try {
      const [task, user] = await Promise.all([
        Task.findById(c.taskId).select('taskCode type subreddit'),
        User.findOne({ discordId: c.discordId }).select('ticketChannelId'),
      ]);
      if (!task || !user?.ticketChannelId) {
        c.reminderSent = true;
        await c.save();
        continue;
      }
      const ch = await client.channels.fetch(user.ticketChannelId).catch(() => null);
      if (ch) {
        const ts = Math.floor(new Date(c.deadline).getTime() / 1000);
        await ch.send({
          content: `⏰ <@${c.discordId}> — only ~${windowMin} min left on **${task.taskCode}** (${task.type}, r/${task.subreddit}). Deadline <t:${ts}:R>. Submit before time runs out.`,
        });
      }
      c.reminderSent = true;
      await c.save();
    } catch (err) {
      logger.warn({ err, claimId: c._id }, 'claim reminder failed');
    }
  }
  if (due.length) logger.info({ n: due.length }, 'claim reminders sent');
}

module.exports = { run };
