const { SlashCommandBuilder } = require('discord.js');
const RAS = require('../services/RedditAccountService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove-account').setDescription('Unlink a Reddit account.')
    .addStringOption((o) => o.setName('username').setDescription('Reddit username').setRequired(true)),
  async execute(interaction) {
    try {
      const a = await RAS.removeAccount(interaction.user.id, interaction.options.getString('username'));
      return interaction.reply({ content: `Unlinked **u/${a.redditUsername}**.`, ephemeral: true });
    } catch (err) {
      return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }
  },
};
