const { EmbedBuilder } = require('discord.js');
const VerificationService = require('../../services/VerificationService');
const { isModerator } = require('../../middleware/permissions');

module.exports = {
  async execute(interaction) {
    if (!isModerator(interaction.member)) {
      return interaction.reply({ content: 'Moderators only.', ephemeral: true });
    }
    const [, accountId] = interaction.customId.split(':');

    await interaction.deferUpdate();

    let acc;
    try {
      acc = await VerificationService.approve({ accountId, moderatorId: interaction.user.id });
    } catch (err) {
      return interaction.followUp({ content: `❌ ${err.message}`, ephemeral: true });
    }

    const original = interaction.message.embeds[0];
    const updated = EmbedBuilder.from(original)
      .setTitle(`✅ Verified — u/${acc.redditUsername}`)
      .setColor(0x2ecc71)
      .addFields({ name: 'Approved by', value: `<@${interaction.user.id}>`, inline: true });

    await interaction.message.edit({ embeds: [updated], components: [] });
    await interaction.followUp({
      content: `<@${acc.discordId}> ✅ u/${acc.redditUsername} verified — you can now claim tasks with it.`,
      allowedMentions: { users: [acc.discordId] },
    });
  },
};
