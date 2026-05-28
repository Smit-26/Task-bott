const TaskService = require('../../services/TaskService');
const broadcast = require('../../services/BroadcastService');

// CustomId: claimCancel:<claimId>  (claimId is the reservation)
module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');

    await interaction.deferUpdate();
    const cancelled = await TaskService.cancelReservation(claimId, interaction.user.id).catch(() => null);
    if (cancelled?.taskId) {
      await broadcast.refresh(interaction.client, cancelled.taskId).catch(() => {});
    }
    // Picker is ephemeral — clear contents instead of delete.
    await interaction.editReply({ content: '❎ Reservation cancelled.', embeds: [], components: [] }).catch(() => {});
  },
};
