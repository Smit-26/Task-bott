const {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const ticket = require('../services/TicketService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify-account')
    .setDescription('Submit a Reddit account for moderator verification (run inside your ticket).'),
  async execute(interaction) {
    // Ensure user has a registered ticket BEFORE opening the modal so they get clear feedback.
    try {
      await ticket.getTicket(interaction.guild, interaction.member);
    } catch (err) {
      return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('verifyAccountModal')
      .setTitle('Verify Reddit Account');

    const username = new TextInputBuilder()
      .setCustomId('redditUsername')
      .setLabel('Reddit username (no u/)')
      .setStyle(TextInputStyle.Short)
      .setMinLength(3)
      .setMaxLength(20)
      .setRequired(true);

    const profileUrl = new TextInputBuilder()
      .setCustomId('profileUrl')
      .setLabel('Reddit profile URL')
      .setPlaceholder('https://www.reddit.com/user/<name>')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const cqsPostUrl = new TextInputBuilder()
      .setCustomId('cqsPostUrl')
      .setLabel('CQS proof post URL')
      .setPlaceholder('https://www.reddit.com/r/<sub>/comments/...')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    modal.addComponents(
      new ActionRowBuilder().addComponents(username),
      new ActionRowBuilder().addComponents(profileUrl),
      new ActionRowBuilder().addComponents(cqsPostUrl),
    );

    return interaction.showModal(modal);
  },
};
