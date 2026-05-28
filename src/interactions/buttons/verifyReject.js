const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { isModerator } = require('../../middleware/permissions');

module.exports = {
  async execute(interaction) {
    if (!isModerator(interaction.member)) {
      return interaction.reply({ content: 'Moderators only.', ephemeral: true });
    }
    const [, accountId] = interaction.customId.split(':');

    const modal = new ModalBuilder()
      .setCustomId(`verifyRejectModal:${accountId}`)
      .setTitle('Reject verification');

    const reason = new TextInputBuilder()
      .setCustomId('reason')
      .setLabel('Reason')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);

    modal.addComponents(new ActionRowBuilder().addComponents(reason));
    return interaction.showModal(modal);
  },
};
