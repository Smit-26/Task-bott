const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');

module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');
    const modal = new ModalBuilder().setCustomId(`declineModal:${claimId}`).setTitle('Decline Task');
    const reason = new TextInputBuilder().setCustomId('reason').setLabel('Reason').setPlaceholder('e.g. shadowban, karma, bouncer')
      .setStyle(TextInputStyle.Paragraph).setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(reason));
    await interaction.showModal(modal);
  },
};
