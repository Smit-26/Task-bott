const { SlashCommandBuilder, ChannelType } = require('discord.js');
const ticket = require('../services/TicketService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set-ticket')
    .setDescription('Register the current channel as your private ticket. Run inside your ticket.')
    .addChannelOption((o) =>
      o.setName('channel')
        .setDescription('Override: pick a different channel (optional)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.PrivateThread, ChannelType.PublicThread)
        .setRequired(false)),
  async execute(interaction) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    await ticket.setTicket(interaction.guild, interaction.member, channel);
    return interaction.reply({ content: `✅ Registered <#${channel.id}> as your ticket. Future claims will be delivered there.`, ephemeral: true });
  },
};
