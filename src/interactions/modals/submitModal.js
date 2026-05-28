const SubmissionService = require('../../services/SubmissionService');
const TicketService = require('../../services/TicketService');
const CampaignService = require('../../services/CampaignService');
const broadcast = require('../../services/BroadcastService');
const config = require('../../config');

module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');
    await interaction.deferReply({ ephemeral: true });
    const url = interaction.fields.getTextInputValue('url').trim();
    const notes = interaction.fields.getTextInputValue('notes')?.trim() || '';

    let submission; let task;
    try {
      ({ submission, task } = await SubmissionService.submit({
        claimId, discordId: interaction.user.id, url, notes,
      }));
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    await broadcast.refresh(interaction.client, task._id).catch(() => {});

    // If this submission closes out a campaign, announce in the bot tasks channel.
    if (task.campaignId) {
      await CampaignService.maybeCompleteCampaign(task.campaignId, interaction.client).catch(() => {});
    }

    // Mod-visible audit ping (unchanged).
    if (config.discord.logChannelId) {
      const ch = await interaction.client.channels.fetch(config.discord.logChannelId).catch(() => null);
      if (ch) await ch.send(`📥 Submission \`${submission._id}\` from <@${interaction.user.id}> on **${task.taskCode}** — ${url}`).catch(() => {});
    }

    // Visible ticket confirmation — plain text, no embed.
    try {
      const ticketCh = await TicketService.getTicket(interaction.guild, interaction.member);
      await ticketCh.send({ content: `✅ Task submitted — awaiting verification.\n${url}` });
    } catch {
      // best-effort
    }

    return interaction.editReply({ content: '✅ Task submitted successfully.' });
  },
};
