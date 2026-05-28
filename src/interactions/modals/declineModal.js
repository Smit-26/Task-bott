const TaskService = require('../../services/TaskService');
const broadcast = require('../../services/BroadcastService');
const { cleanupClaimMessages } = require('../../utils/ticketCleanup');
const { Claim } = require('../../models');
const config = require('../../config');

module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');
    const reason = interaction.fields.getTextInputValue('reason').trim();
    await interaction.deferReply({ ephemeral: true });

    // Snapshot ticket message ids before decline flips claim status.
    const pre = await Claim.findOne({ _id: claimId }).lean().catch(() => null);

    const claim = await TaskService.decline({ claimId, discordId: interaction.user.id, reason });

    if (pre) await cleanupClaimMessages(interaction.client, pre).catch(() => {});

    // Try refreshing first; if broadcast was wiped (single-slot announce flow), re-broadcast.
    await broadcast.rebroadcastIfFree(interaction.client, claim.taskId).catch(() => {});

    if (config.discord.logChannelId) {
      const ch = await interaction.client.channels.fetch(config.discord.logChannelId).catch(() => null);
      if (ch) await ch.send(`🚫 Decline by <@${interaction.user.id}> on claim \`${claim._id}\`: ${reason}`).catch(() => {});
    }

    await interaction.editReply({ content: '✅ Declined. Slot reopened.' });
  },
};
