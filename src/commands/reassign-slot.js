const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Task } = require('../models');
const TaskService = require('../services/TaskService');
const broadcast = require('../services/BroadcastService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reassign-slot').setDescription('Reopen a slot by content index (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code').setRequired(true))
    .addIntegerOption((o) => o.setName('index').setDescription('Content index (0-based)').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const t = await Task.findOne({ taskCode: interaction.options.getString('task-code') });
    if (!t) return interaction.reply({ content: 'Not found.', ephemeral: true });
    await TaskService.reassignSlot({ taskId: t._id, contentIndex: interaction.options.getInteger('index'), actorId: interaction.user.id });
    await broadcast.refresh(interaction.client, t._id);
    return interaction.reply({ content: 'Slot reopened.', ephemeral: true });
  },
};
