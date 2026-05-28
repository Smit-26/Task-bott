const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const VerificationService = require('../../services/VerificationService');
const ticket = require('../../services/TicketService');
const config = require('../../config');

module.exports = {
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    let ch;
    try {
      ch = await ticket.getTicket(interaction.guild, interaction.member);
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    const redditUsername = interaction.fields.getTextInputValue('redditUsername');
    const profileUrl = interaction.fields.getTextInputValue('profileUrl').trim();
    const cqsPostUrl = interaction.fields.getTextInputValue('cqsPostUrl').trim();

    let acc;
    try {
      acc = await VerificationService.submitVerification({
        discordId: interaction.user.id,
        redditUsername,
        profileUrl,
        cqsPostUrl,
      });
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }

    const embed = new EmbedBuilder()
      .setTitle(`🔎 Account Verification Request — u/${acc.redditUsername}`)
      .setColor(0xf1c40f)
      .addFields(
        { name: 'Submitted by', value: `<@${interaction.user.id}>`, inline: true },
        { name: 'Reddit username', value: `u/${acc.redditUsername}`, inline: true },
        { name: 'Profile URL', value: acc.profileUrl, inline: false },
        { name: 'CQS post URL', value: acc.cqsPostUrl, inline: false },
        { name: 'Submitted at', value: `<t:${Math.floor(acc.submittedAt.getTime() / 1000)}:F>`, inline: false },
      )
      .setFooter({ text: `Account ${acc._id}` });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`verifyApprove:${acc._id}`).setLabel('Approve').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`verifyReject:${acc._id}`).setLabel('Reject').setStyle(ButtonStyle.Danger),
    );

    const modPing = config.discord.modRoleId ? `<@&${config.discord.modRoleId}>` : '';
    const message = await ch.send({
      content: `${modPing} new verification request from <@${interaction.user.id}>`,
      embeds: [embed],
      components: [row],
      allowedMentions: { roles: config.discord.modRoleId ? [config.discord.modRoleId] : [], users: [interaction.user.id] },
    });

    await VerificationService.attachReviewMessage(acc._id, ch.id, message.id);

    return interaction.editReply({ content: `✅ Verification submitted. Moderators will review in <#${ch.id}>.` });
  },
};
