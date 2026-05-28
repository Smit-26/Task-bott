const { User } = require('../models');

// Resolve the user's registered ticket channel. We DO NOT create channels —
// users already have a ticket from an external ticket bot. They register it
// once via /set-ticket inside that channel.
async function getTicket(guild, member) {
  const user = await User.findOneAndUpdate(
    { discordId: member.id },
    { $setOnInsert: { discordId: member.id }, $set: { username: member.user.username } },
    { new: true, upsert: true }
  );
  if (!user.ticketChannelId) {
    throw new Error('No ticket registered. Open your ticket and run `/set-ticket` there first.');
  }
  const ch = await guild.channels.fetch(user.ticketChannelId).catch(() => null);
  if (!ch) {
    user.ticketChannelId = null;
    await user.save();
    throw new Error('Your saved ticket channel no longer exists. Run `/set-ticket` in your new ticket.');
  }
  return ch;
}

async function setTicket(guild, member, channel) {
  // Sanity: must be a text channel in same guild and the member must have view access.
  if (channel.guild.id !== guild.id) throw new Error('Channel not in this server.');
  const perms = channel.permissionsFor(member);
  if (!perms?.has('ViewChannel')) throw new Error('You do not have access to that channel.');

  await User.findOneAndUpdate(
    { discordId: member.id },
    {
      $set: { ticketChannelId: channel.id, username: member.user.username },
      $setOnInsert: { discordId: member.id },
    },
    { upsert: true }
  );
}

module.exports = { getTicket, setTicket };
