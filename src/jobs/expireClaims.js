const { Claim } = require('../models');
const TaskService = require('../services/TaskService');
const broadcast = require('../services/BroadcastService');
const { cleanupClaimMessages } = require('../utils/ticketCleanup');
const logger = require('../utils/logger');

async function run(client) {
  const due = await Claim.find({ status: 'active', deadline: { $lte: new Date() } }).limit(100);
  for (const c of due) {
    // Wipe task-detail messages from user's ticket first — user loses access since they didn't submit.
    if (client) await cleanupClaimMessages(client, c).catch(() => {});

    await TaskService.expireClaim(c._id);
    if (client) await broadcast.rebroadcastIfFree(client, c.taskId).catch(() => {});

    // Notify user in their ticket if possible
    try {
      const { User } = require('../models');
      const u = await User.findOne({ discordId: c.discordId });
      if (u?.ticketChannelId && client) {
        const ch = await client.channels.fetch(u.ticketChannelId).catch(() => null);
        if (ch) await ch.send(`⏰ Claim \`${c._id}\` expired — slot reopened and task details removed.`);
      }
    } catch (err) { logger.warn({ err }, 'expire notify failed'); }
  }
  if (due.length) logger.info({ n: due.length }, 'claims expired');
}

module.exports = { run };
