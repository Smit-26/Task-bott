const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator } = require('../middleware/permissions');
const CampaignService = require('../services/CampaignService');
const CampaignMirrorService = require('../services/CampaignMirrorService');
const broadcast = require('../services/BroadcastService');
const { Task, Claim, Campaign } = require('../models');
const { cleanupClaimMessages } = require('../utils/ticketCleanup');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cancel-campaign').setDescription('Cancel a campaign and all its child tasks (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('campaign-code').setDescription('Campaign code (e.g. CMP-ABC123)').setRequired(true)),
  async execute(interaction) {
    if (!isModerator(interaction.member)) return interaction.reply({ content: 'Mod only.', ephemeral: true });
    const code = interaction.options.getString('campaign-code').trim();
    await interaction.deferReply({ ephemeral: true });

    // Resolve campaign first so we can snapshot its child tasks + active claims BEFORE force-expire wipes them.
    const campPre = await Campaign.findOne({ campaignCode: code });
    if (!campPre) return interaction.editReply({ content: `❌ Campaign ${code} not found.` });

    const childTasks = await Task.find({ campaignId: campPre._id });
    const childTaskIds = childTasks.map((t) => t._id);
    const activeClaimsSnapshot = await Claim.find({
      taskId: { $in: childTaskIds },
      status: 'active',
    }).lean();

    let camp;
    try {
      camp = await CampaignService.cancelCampaign(code, interaction.user.id);
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    // Wipe task-detail messages from every claimant's ticket — they lose access to cancelled content.
    for (const c of activeClaimsSnapshot) {
      await cleanupClaimMessages(interaction.client, c).catch(() => {});
    }

    // Delete every child task's broadcast embed AND any lingering "Claimed by" announce
    // message from bot-tasks channel — claim button gone with the message.
    const tasks = await Task.find({ campaignId: camp._id });
    for (const t of tasks) {
      if (t.broadcastMessageId || t.announceMessageId) {
        await broadcast.deleteBroadcast(interaction.client, t).catch(() => {});
      }
    }

    await CampaignMirrorService.upsertCampaignRow(camp).catch(() => {});

    return interaction.editReply({
      content: `✅ Cancelled ${camp.campaignCode} — ${tasks.length} tasks removed from bot tasks, ${activeClaimsSnapshot.length} claimant ticket(s) cleared.`,
    });
  },
};
