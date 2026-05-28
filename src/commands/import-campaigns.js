const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isAdmin, isModerator } = require('../middleware/permissions');
const CampaignSourceService = require('../services/CampaignSourceService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('import-campaigns')
    .setDescription('Ingest pending rows from the Campaigns_Input sheet (admin/mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    if (!isAdmin(interaction.member) && !isModerator(interaction.member)) {
      return interaction.reply({ content: 'Admins/mods only.', ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });

    let summary;
    try {
      summary = await CampaignSourceService.importPending({
        moderatorId: interaction.user.id,
        client: interaction.client,
      });
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    const errLine = summary.errors.length
      ? `\nErrors: ${summary.errors.length} (rows ${summary.errors.map((e) => e.row).join(', ')})`
      : '';
    return interaction.editReply({
      content: `✅ Campaigns imported: ${summary.imported} · Scheduled: ${summary.scheduled}${errLine}`,
    });
  },
};
