const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isAdmin } = require('../middleware/permissions');
const { Task, TaskContent, Claim } = require('../models');
const audit = require('../services/AuditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('delete-task').setDescription('Hard-delete a task (admin only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code').setRequired(true)),
  async execute(interaction) {
    if (!isAdmin(interaction.member)) return interaction.reply({ content: 'Admin only.', ephemeral: true });
    const t = await Task.findOne({ taskCode: interaction.options.getString('task-code') });
    if (!t) return interaction.reply({ content: 'Not found.', ephemeral: true });
    t.status = 'deleted'; await t.save();
    await Claim.updateMany({ taskId: t._id, status: 'active' }, { $set: { status: 'cancelled' } });
    await TaskContent.updateMany({ taskId: t._id }, { $set: { status: 'available', assignedTo: null, assignedRedditAccount: null, claimId: null } });
    await audit.log({ actor: interaction.user.id, action: 'task.delete', target: t._id });
    return interaction.reply({ content: `Deleted ${t.taskCode}.`, ephemeral: true });
  },
};
