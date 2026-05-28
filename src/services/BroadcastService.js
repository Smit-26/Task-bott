const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const dayjs = require('dayjs');
const config = require('../config');
const { Task } = require('../models');

const TYPE_LABEL = { post: 'Post', comment: 'Comment', reply: 'Reply' };

function buildEmbed(task) {
  const remaining = task.totalSlots - task.claimedCount;
  const statusLine = {
    open: '🟢 Open — First Come First Serve',
    closed: '🟡 Closed',
    expired: '🔴 Expired',
    completed: '✅ Completed',
    deleted: '🗑️ Deleted',
  }[task.status] || task.status;

  const embed = new EmbedBuilder()
    .setTitle(`${task.mega ? 'MEGA ' : ''}${TYPE_LABEL[task.type]} Task`)
    .setColor(task.status === 'open' ? 0x2ecc71 : task.status === 'expired' ? 0xe74c3c : 0xf1c40f)
    .addFields(
      { name: 'Subreddit', value: `r/${task.subreddit}`, inline: true },
      { name: 'Type', value: TYPE_LABEL[task.type] + (task.mega ? ' (MEGA)' : ''), inline: true },
    );

  if (task.expiresAt) {
    embed.addFields({ name: 'Expiry', value: `<t:${Math.floor(new Date(task.expiresAt).getTime() / 1000)}:R>`, inline: true });
  }

  embed.addFields(
    { name: 'Slots', value: `Claimed: ${task.claimedCount} / ${task.totalSlots}\nRemaining: ${remaining}`, inline: false },
    { name: 'Status', value: statusLine, inline: false },
    { name: 'Task ID', value: `||${task.taskCode}||`, inline: false },
  )
    .setTimestamp(new Date());

  if (task.instructions) embed.addFields({ name: 'Instructions', value: task.instructions.slice(0, 1024) });
  return embed;
}

function buildRow(task) {
  const disabled = task.status !== 'open' || task.claimedCount >= task.totalSlots;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`claim:${task._id}`)
      .setLabel(disabled ? 'Unavailable' : 'Claim Task')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled)
  );
  return row;
}

async function broadcast(client, task) {
  const channel = await client.channels.fetch(config.discord.taskChannelId);
  const content = config.discord.verifiedRoleId ? `<@&${config.discord.verifiedRoleId}>` : null;
  const msg = await channel.send({
    content: content || undefined,
    embeds: [buildEmbed(task)],
    components: [buildRow(task)],
    allowedMentions: { roles: config.discord.verifiedRoleId ? [config.discord.verifiedRoleId] : [] },
  });
  task.broadcastChannelId = channel.id;
  task.broadcastMessageId = msg.id;
  await task.save();
  return msg;
}

async function refresh(client, taskId) {
  const task = await Task.findById(taskId);
  if (!task || !task.broadcastMessageId) return;
  const ch = await client.channels.fetch(task.broadcastChannelId).catch(() => null);
  if (!ch) return;
  const msg = await ch.messages.fetch(task.broadcastMessageId).catch(() => null);
  if (!msg) return;
  await msg.edit({ embeds: [buildEmbed(task)], components: [buildRow(task)] });
}

// Delete any bot-tasks-channel message tied to this task — live broadcast embed
// AND the post-full-claim "Claimed by" announce message (if still on screen).
// Used by cancel/expire flows.
async function deleteBroadcast(client, task) {
  // Live broadcast embed.
  if (task?.broadcastMessageId && task?.broadcastChannelId) {
    const ch = await client.channels.fetch(task.broadcastChannelId).catch(() => null);
    if (ch) {
      const msg = await ch.messages.fetch(task.broadcastMessageId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
    }
    task.broadcastChannelId = null;
    task.broadcastMessageId = null;
  }
  // Post-full-claim "Claimed by ..." announce (lingers 5 min before its own auto-delete).
  if (task?.announceMessageId && task?.announceChannelId) {
    const ch = await client.channels.fetch(task.announceChannelId).catch(() => null);
    if (ch) {
      const msg = await ch.messages.fetch(task.announceMessageId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
    }
    task.announceChannelId = null;
    task.announceMessageId = null;
  }
  await task.save();
}

// Replace the broadcast with a "Claimed by X, see ticket Y" embed and auto-delete after `ms` ms.
// Called when a task is fully claimed (single-slot first claim, or mega last claim).
async function announceClaimAndExpire(client, task, claimerId, ticketChannelId, ms = 300_000) {
  if (!task?.broadcastMessageId || !task?.broadcastChannelId) return;
  const ch = await client.channels.fetch(task.broadcastChannelId).catch(() => null);
  if (!ch) return;
  const msg = await ch.messages.fetch(task.broadcastMessageId).catch(() => null);
  if (!msg) return;

  const announce = new EmbedBuilder()
    .setTitle('✅ Task Claimed')
    .setColor(0x95a5a6)
    .setDescription(`Claimed by <@${claimerId}> — see ticket <#${ticketChannelId}>.`)
    .addFields(
      { name: 'Type', value: `${task.type}${task.mega ? ' (mega)' : ''}`, inline: true },
      { name: 'Subreddit', value: `r/${task.subreddit}`, inline: true },
      { name: 'Task ID', value: `||${task.taskCode}||`, inline: true },
    )
    .setFooter({ text: 'This message will disappear in 5 minutes.' })
    .setTimestamp(new Date());

  await msg.edit({ content: '', embeds: [announce], components: [] }).catch(() => {});

  // Cache pointers locally — we null them on the task doc before setTimeout fires
  // so a refresh() between now and 60s does not try to re-edit a doomed message.
  const channelId = task.broadcastChannelId;
  const messageId = task.broadcastMessageId;
  task.broadcastChannelId = null;
  task.broadcastMessageId = null;
  // Keep announce ids so cancel-campaign / deleteBroadcast can wipe early if needed.
  task.announceChannelId = channelId;
  task.announceMessageId = messageId;
  await task.save().catch(() => {});

  setTimeout(() => {
    (async () => {
      const c = await client.channels.fetch(channelId).catch(() => null);
      if (!c) return;
      const m = await c.messages.fetch(messageId).catch(() => null);
      if (m) await m.delete().catch(() => {});
    })();
  }, ms).unref?.();
}

// Re-broadcast a task that lost its broadcast message (decline / expire after full-claim announce).
// No-op if task already has a live broadcast, is not open, or has no remaining slots.
async function rebroadcastIfFree(client, taskId) {
  const task = await Task.findById(taskId);
  if (!task) return null;
  if (task.status !== 'open') return null;
  if (task.claimedCount >= task.totalSlots) return null;
  if (task.broadcastMessageId) {
    // Live broadcast exists — refresh it instead.
    await refresh(client, taskId).catch(() => {});
    return null;
  }
  return broadcast(client, task);
}

module.exports = { broadcast, refresh, deleteBroadcast, announceClaimAndExpire, rebroadcastIfFree, buildEmbed };
