const { Claim } = require('../models');

// Delete all bot-posted task-detail messages tied to a claim, then clear the list.
// Used when a claim expires (recycled) or is declined — user must lose access to the content.
async function cleanupClaimMessages(client, claim) {
  if (!client || !claim) return;
  const channelId = claim.ticketChannelId;
  const ids = claim.ticketMessageIds || [];
  if (!channelId || !ids.length) return;

  const ch = await client.channels.fetch(channelId).catch(() => null);
  if (ch) {
    for (const id of ids) {
      const m = await ch.messages.fetch(id).catch(() => null);
      if (m) await m.delete().catch(() => {});
    }
  }
  await Claim.updateOne(
    { _id: claim._id },
    { $set: { ticketMessageIds: [] } }
  ).catch(() => {});
}

module.exports = { cleanupClaimMessages };
