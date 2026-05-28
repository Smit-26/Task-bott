const { SlashCommandBuilder } = require('discord.js');
const RAS = require('../services/RedditAccountService');

const BADGE = {
  approved: '✅ verified',
  pending: '⏳ pending review',
  rejected: '❌ rejected',
  unverified: '⚪ unverified',
};

module.exports = {
  data: new SlashCommandBuilder().setName('list-accounts').setDescription('List your Reddit accounts.'),
  async execute(interaction) {
    const accs = await RAS.listAccounts(interaction.user.id);
    if (!accs.length) return interaction.reply({ content: 'No accounts linked.', ephemeral: true });
    const lines = accs.map((a) => {
      const badge = BADGE[a.verificationStatus] || BADGE.unverified;
      const note = a.note ? ` — ${a.note}` : '';
      return `• u/${a.redditUsername} — ${badge}${note}`;
    });
    return interaction.reply({ content: lines.join('\n'), ephemeral: true });
  },
};
