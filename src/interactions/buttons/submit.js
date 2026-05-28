const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');

module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');
    const modal = new ModalBuilder().setCustomId(`submitModal:${claimId}`).setTitle('Submit Task');
    const url = new TextInputBuilder().setCustomId('url').setLabel('Submission URL').setStyle(TextInputStyle.Short).setRequired(true);
    const notes = new TextInputBuilder().setCustomId('notes').setLabel('Notes (optional)').setStyle(TextInputStyle.Paragraph).setRequired(false);
    modal.addComponents(new ActionRowBuilder().addComponents(url), new ActionRowBuilder().addComponents(notes));
    await interaction.showModal(modal);
  },
};
