const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Task } = require('../models');
const broadcast = require('../services/BroadcastService');
const audit = require('../services/AuditService');
const dayjs = require('dayjs');
const { parseDuration } = require('../utils/duration');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('edit-task').setDescription('Edit task fields (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('task-code').setDescription('Task code (T-XXXXXX)').setRequired(true))
    .addStringOption((o) => o.setName('instructions').setDescription('New instructions'))
    .addStringOption((o) => o.setName('extend').setDescription('Extend expiry (e.g. 2h, 1d)'))
    .addNumberOption((o) => o.setName('pay-override').setDescription('New per-slot pay override')),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const code = interaction.options.getString('task-code');
    const task = await Task.findOne({ taskCode: code });
    if (!task) return interaction.reply({ content: 'Task not found.', ephemeral: true });

    const newInstr = interaction.options.getString('instructions');
    const extend = interaction.options.getString('extend');
    const pay = interaction.options.getNumber('pay-override');

    if (newInstr !== null && newInstr !== undefined) task.instructions = newInstr;
    if (extend) {
      const ms = parseDuration(extend);
      if (!ms) return interaction.reply({ content: 'Bad duration.', ephemeral: true });
      task.expiresAt = dayjs(task.expiresAt).add(ms, 'millisecond').toDate();
    }
    if (pay !== null && pay !== undefined) task.payOverride = pay;
    await task.save();

    await audit.log({ actor: interaction.user.id, action: 'task.edit', target: task._id });
    await broadcast.refresh(interaction.client, task._id);
    return interaction.reply({ content: `Updated **${task.taskCode}**.`, ephemeral: true });
  },
};
