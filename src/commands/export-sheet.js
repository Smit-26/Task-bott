const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const config = require('../config');

module.exports = {
  data: new SlashCommandBuilder().setName('export-sheet').setDescription('Get Google Sheet link (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    if (!config.sheets.sheetId) return interaction.reply({ content: 'Sheet not configured.', ephemeral: true });
    return interaction.reply({ content: `https://docs.google.com/spreadsheets/d/${config.sheets.sheetId}`, ephemeral: true });
  },
};
