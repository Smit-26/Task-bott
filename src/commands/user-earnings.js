const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const PaymentService = require('../services/PaymentService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('user-earnings').setDescription('Your earnings (or someone else\'s if mod).')
    .addUserOption((o) => o.setName('user').setDescription('User')),
  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const { isModerator } = require('../middleware/permissions');
    if (target.id !== interaction.user.id && !isModerator(interaction.member)) {
      return interaction.reply({ content: 'You can only check your own earnings.', ephemeral: true });
    }
    const e = await PaymentService.userEarnings(target.id);
    const embed = new EmbedBuilder().setTitle(`Earnings — ${target.tag}`)
      .addFields(
        { name: 'Completed', value: String(e.completed), inline: true },
        { name: 'Live', value: String(e.live), inline: true },
        { name: 'Removed', value: String(e.removed), inline: true },
        { name: 'Pending check', value: String(e.pending), inline: true },
        { name: 'Payable', value: `$${e.payable.toFixed(2)}`, inline: true },
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
