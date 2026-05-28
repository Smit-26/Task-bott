const { SlashCommandBuilder, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const PaymentService = require('../services/PaymentService');

module.exports = {
  data: new SlashCommandBuilder().setName('export-payments').setDescription('Export payable rows as CSV (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const rows = await PaymentService.summary();
    const csv = ['discord_id,reddit_username,posts,comments,replies,amount_usd']
      .concat(rows.map((r) => [r.discordId, r.redditUsername, r.post, r.comment, r.reply, r.amount.toFixed(2)].join(',')))
      .join('\n');
    const buf = Buffer.from(csv, 'utf8');
    const att = new AttachmentBuilder(buf, { name: `payments-${Date.now()}.csv` });
    return interaction.reply({ files: [att], ephemeral: true });
  },
};
