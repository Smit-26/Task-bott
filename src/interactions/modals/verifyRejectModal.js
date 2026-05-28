const { EmbedBuilder } = require('discord.js');
const VerificationService = require('../../services/VerificationService');
const { isModerator } = require('../../middleware/permissions');

module.exports = {
  async execute(interaction) {
    if (!isModerator(interaction.member)) {
      return interaction.reply({ content: 'Moderators only.', ephemeral: true });
    }
    const [, accountId] = interaction.customId.split(':');
    const reason = interaction.fields.getTextInputValue('reason').trim();

    await interaction.deferReply({ ephemeral: true });

    let acc;
    try {
      acc = await VerificationService.reject({ accountId, moderatorId: interaction.user.id, reason });
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    // Edit the original review embed if we persisted its location.
    if (acc.reviewChannelId && acc.reviewMessageId) {
      try {
        const ch = await interaction.guild.channels.fetch(acc.reviewChannelId);
        const msg = await ch.messages.fetch(acc.reviewMessageId);
        const original = msg.embeds[0];
        const updated = EmbedBuilder.from(original)
          .setTitle(`❌ Rejected — u/${acc.redditUsername}`)
          .setColor(0xe74c3c)
          .addFields(
            { name: 'Rejected by', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Reason', value: acc.rejectionReason, inline: false },
          );
        await msg.edit({ embeds: [updated], components: [] });
        await ch.send({
          content: `<@${acc.discordId}> ❌ verification rejected: ${acc.rejectionReason}\nRe-submit with \`/verify-account\` once fixed.`,
          allowedMentions: { users: [acc.discordId] },
        });
      } catch (_) {
        // best-effort; user still gets the editReply confirmation
      }
    }

    return interaction.editReply({ content: '✅ Rejected.' });
  },
};
