const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Task, Claim, Submission } = require('../models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('task-stats').setDescription('Show task stats (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const t = await Task.findOne({ taskCode: interaction.options.getString('task-code') });
    if (!t) return interaction.reply({ content: 'Not found.', ephemeral: true });

    const active = await Claim.countDocuments({ taskId: t._id, status: 'active' });
    const submitted = await Submission.countDocuments({ taskId: t._id });
    const declined = await Claim.countDocuments({ taskId: t._id, status: 'declined' });
    const expired = await Claim.countDocuments({ taskId: t._id, status: 'expired' });

    const embed = new EmbedBuilder().setTitle(`Stats — ${t.taskCode}`)
      .addFields(
        { name: 'Type', value: `${t.mega ? 'MEGA ' : ''}${t.type}`, inline: true },
        { name: 'Slots', value: `${t.claimedCount}/${t.totalSlots}`, inline: true },
        { name: 'Status', value: t.status, inline: true },
        { name: 'Active claims', value: String(active), inline: true },
        { name: 'Submitted', value: String(submitted), inline: true },
        { name: 'Declined', value: String(declined), inline: true },
        { name: 'Expired', value: String(expired), inline: true },
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
