const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Task } = require('../models');
const TaskService = require('../services/TaskService');
const broadcast = require('../services/BroadcastService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('close-task').setDescription('Close a task to new claims (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const t = await Task.findOne({ taskCode: interaction.options.getString('task-code') });
    if (!t) return interaction.reply({ content: 'Not found.', ephemeral: true });

    await TaskService.closeTask(t._id, interaction.user.id);

    // Wipe broadcast embed + any lingering "Claimed by" announce from bot-tasks channel.
    const fresh = await Task.findById(t._id);
    if (fresh && (fresh.broadcastMessageId || fresh.announceMessageId)) {
      await broadcast.deleteBroadcast(interaction.client, fresh).catch(() => {});
    }

    return interaction.reply({ content: `Closed ${t.taskCode} — removed from bot tasks channel.`, ephemeral: true });
  },
};
