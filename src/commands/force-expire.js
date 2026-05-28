const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Task } = require('../models');
const TaskService = require('../services/TaskService');
const broadcast = require('../services/BroadcastService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('force-expire').setDescription('Force-expire a task (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const t = await Task.findOne({ taskCode: interaction.options.getString('task-code') });
    if (!t) return interaction.reply({ content: 'Not found.', ephemeral: true });
    await TaskService.forceExpireTask(t._id, interaction.user.id);
    await broadcast.refresh(interaction.client, t._id);
    return interaction.reply({ content: `Expired ${t.taskCode}.`, ephemeral: true });
  },
};
