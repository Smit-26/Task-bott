const config = require('../../config');
const cooldown = require('../../middleware/cooldown');
const audit = require('../../services/AuditService');

module.exports = {
  async execute(interaction) {
    const [, claimId] = interaction.customId.split(':');

    const wait = cooldown.check(`pingmod:${interaction.user.id}`, config.timings.pingModCooldown);
    if (wait > 0) {
      return interaction.reply({ content: `On cooldown — ${wait}s left.`, ephemeral: true });
    }

    // Ephemeral ACK only — does NOT touch the original message's components,
    // so Submit / Decline / Ping Moderator stay clickable afterwards.
    await interaction.deferReply({ ephemeral: true });

    const mention = config.discord.modRoleId ? `<@&${config.discord.modRoleId}>` : 'Moderators';
    await interaction.channel.send({
      content: `${mention} — <@${interaction.user.id}> needs help on claim \`${claimId}\`.`,
      allowedMentions: {
        roles: config.discord.modRoleId ? [config.discord.modRoleId] : [],
        users: [interaction.user.id],
      },
    }).catch(() => {});

    await audit.log({ actor: interaction.user.id, action: 'support.ping', target: claimId });

    await interaction.editReply({
      content: '✅ Moderators pinged. You can still use Submit Task or Decline above.',
    });
  },
};
