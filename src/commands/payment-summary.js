const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const PaymentService = require('../services/PaymentService');

module.exports = {
  data: new SlashCommandBuilder().setName('payment-summary').setDescription('Payment summary (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const rows = await PaymentService.summary();
    if (!rows.length) return interaction.reply({ content: 'No payable rows.', ephemeral: true });

    const top = rows.slice(0, 20);
    const lines = top.map((r) => `u/${r.redditUsername} (<@${r.discordId}>) — P:${r.post} C:${r.comment} R:${r.reply} = **$${r.amount.toFixed(2)}**`);
    const total = rows.reduce((s, r) => s + r.amount, 0);

    const embed = new EmbedBuilder().setTitle('Payment Summary (live, unpaid)')
      .setDescription(lines.join('\n'))
      .setFooter({ text: `Total payable: $${total.toFixed(2)} • ${rows.length} users` });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
