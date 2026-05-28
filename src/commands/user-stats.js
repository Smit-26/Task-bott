const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Claim, Submission, RedditAccount } = require('../models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('user-stats').setDescription('Show stats for a user (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const target = interaction.options.getUser('user');
    const accounts = await RedditAccount.find({ discordId: target.id, active: true });
    const submitted = await Submission.countDocuments({ discordId: target.id });
    const active = await Claim.countDocuments({ discordId: target.id, status: 'active' });
    const declined = await Claim.countDocuments({ discordId: target.id, status: 'declined' });
    const expired = await Claim.countDocuments({ discordId: target.id, status: 'expired' });

    const embed = new EmbedBuilder().setTitle(`User stats — ${target.tag}`)
      .addFields(
        { name: 'Reddit accounts', value: accounts.map((a) => `u/${a.redditUsername}`).join(', ') || '*none*' },
        { name: 'Submitted', value: String(submitted), inline: true },
        { name: 'Active', value: String(active), inline: true },
        { name: 'Declined', value: String(declined), inline: true },
        { name: 'Expired', value: String(expired), inline: true },
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
