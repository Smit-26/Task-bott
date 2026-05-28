const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const { Submission, PaymentRecord } = require('../models');
const sheets = require('../services/SheetsService');

// Manual live-check: mod toggles submission live/removed/filtered.
module.exports = {
  data: new SlashCommandBuilder()
    .setName('live-check').setDescription('Mark a submission live/removed/filtered (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('submission-id').setDescription('Submission Mongo _id').setRequired(true))
    .addStringOption((o) => o.setName('status').setDescription('live, removed, or filtered').setRequired(true)
      .addChoices(
        { name: 'live', value: 'live' },
        { name: 'removed', value: 'removed' },
        { name: 'filtered', value: 'filtered' },
      )),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const id = interaction.options.getString('submission-id');
    const status = interaction.options.getString('status');
    const s = await Submission.findById(id);
    if (!s) return interaction.reply({ content: 'Submission not found.', ephemeral: true });
    s.liveStatus = status;
    s.paymentStatus = status === 'live' ? 'pending' : 'unpayable';
    await s.save();
    await PaymentRecord.updateOne({ submissionId: s._id }, { $set: { status: status === 'live' ? 'pending' : 'void' } });
    if (s.sheetRow) await sheets.updateLiveStatus(s.sheetRow, status);
    return interaction.reply({ content: `Marked ${id} = **${status}**.`, ephemeral: true });
  },
};
