const TaskService = require('../../services/TaskService');
const cooldown = require('../../middleware/cooldown');
const finishClaimInTicket = require('../../utils/ticketClaimDelivery');
const config = require('../../config');

// CustomId format: claimAccount:<claimId> (reservation id, not taskId)
module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');
    const reddit = interaction.values[0];

    await interaction.deferUpdate();

    let result;
    try {
      result = await TaskService.finalizeClaim({
        claimId, discordId: interaction.user.id, redditUsername: reddit,
      });
    } catch (err) {
      // Release the reservation so the slot doesn't get stuck for everyone else.
      const cancelled = await TaskService.cancelReservation(claimId, interaction.user.id).catch(() => null);
      if (cancelled?.taskId) {
        const broadcast = require('../../services/BroadcastService');
        await broadcast.refresh(interaction.client, cancelled.taskId).catch(() => {});
      }
      await interaction.editReply({
        content: `❌ ${err.message}`,
        components: [],
        embeds: [],
      }).catch(() => {});
      return;
    }

    // Lock per-user claim-rate cooldown.
    cooldown.check(`claim-rate:${interaction.user.id}`, config.timings.claimRateCooldownMinutes * 60);

    // Clear the reservation picker — finalizing message will follow.
    await interaction.editReply({
      content: `✅ Claim confirmed — u/${reddit}.`,
      components: [],
      embeds: [],
    }).catch(() => {});

    await finishClaimInTicket({
      client: interaction.client,
      user: interaction.user,
      member: interaction.member,
      guild: interaction.guild,
      task: result.task,
      content: result.content,
      claim: result.claim,
    });
  },
};
