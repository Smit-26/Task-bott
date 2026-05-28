// Shared post-claim ticket delivery — used by both the auto-claim shortcut
// in the claim button (single-account users) and the claimAccount select handler.

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const broadcast = require('../services/BroadcastService');
const ticketService = require('../services/TicketService');
const { Claim } = require('../models');

function chunkText(str, size = 1990) {
  const out = [];
  const s = String(str || '');
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out.length ? out : [''];
}

async function sendChunked(channel, body, collector) {
  for (const part of chunkText(body)) {
    if (part.trim()) {
      const m = await channel.send({ content: part });
      if (m && collector) collector.push(m.id);
    }
  }
}

const ACTION_VERB = {
  comment: 'Comment on this',
  reply: 'Reply to this',
  post: 'Post on this subreddit',
};

const BODY_LABEL = {
  comment: '**Comment body:**',
  reply: '**Reply body:**',
};

/**
 * Run the full post-claim flow inside the user's ticket.
 * Posts header embed, action URL, content body, action buttons.
 * Handles broadcast lifecycle (announce/expire vs refresh).
 * Records every message ID on the Claim so they can be wiped on expire/decline.
 */
async function finishClaimInTicket({ client, user, member, guild, task, content, claim }) {
  const ch = await ticketService.getTicket(guild, member);

  // Broadcast lifecycle.
  if (task.claimedCount >= task.totalSlots) {
    await broadcast.announceClaimAndExpire(client, task, user.id, ch.id).catch(() => {});
  } else {
    await broadcast.refresh(client, task._id).catch(() => {});
  }

  const deadlineTs = Math.floor(new Date(claim.deadline).getTime() / 1000);
  const reddit = claim.redditUsername;
  const sentIds = [];

  const headerEmbed = new EmbedBuilder()
    .setTitle('✅ Task Claimed')
    .setColor(0x2ecc71)
    .setDescription(`<@${user.id}> — slot locked. Use the account and link below.`)
    .addFields(
      { name: 'Account', value: `\`u/${reddit}\``, inline: true },
      { name: 'Subreddit', value: `r/${task.subreddit}`, inline: true },
      { name: 'Type', value: `${task.type}${task.mega ? ' (mega)' : ''}`, inline: true },
      { name: 'Deadline', value: `<t:${deadlineTs}:R>`, inline: true },
      { name: 'Task ID', value: `||${task.taskCode}||`, inline: true },
    );
  if (task.instructions) {
    headerEmbed.addFields({ name: 'Instructions', value: task.instructions.slice(0, 1024) });
  }

  const headerMsg = await ch.send({
    content: `<@${user.id}>`,
    embeds: [headerEmbed],
    allowedMentions: { users: [user.id] },
  });
  if (headerMsg) sentIds.push(headerMsg.id);

  const body = content?.body || '';
  const verb = ACTION_VERB[task.type] || 'Open this URL';
  const verbMsg = await ch.send({ content: `**${verb}:**` });
  if (verbMsg) sentIds.push(verbMsg.id);
  const urlMsg = await ch.send({ content: task.redditUrl });
  if (urlMsg) sentIds.push(urlMsg.id);

  if (task.type === 'post') {
    const lines = body.split(/\r?\n/);
    const title = (lines[0] || '').replace(/^title:\s*/i, '').trim();
    const rest = lines.slice(1).join('\n').trim();
    if (title && rest) {
      const t1 = await ch.send({ content: '**Post title:**' });
      if (t1) sentIds.push(t1.id);
      await sendChunked(ch, title, sentIds);
      const t2 = await ch.send({ content: '**Post body:**' });
      if (t2) sentIds.push(t2.id);
      await sendChunked(ch, rest, sentIds);
    } else {
      const t3 = await ch.send({ content: '**Post content:**' });
      if (t3) sentIds.push(t3.id);
      await sendChunked(ch, body, sentIds);
    }
  } else {
    const lbl = await ch.send({ content: BODY_LABEL[task.type] || '**Content:**' });
    if (lbl) sentIds.push(lbl.id);
    await sendChunked(ch, body, sentIds);
  }

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`submit:${claim._id}`).setLabel('Submit Task').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`decline:${claim._id}`).setLabel('Decline').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`pingmod:${claim._id}`).setLabel('Ping Moderator').setStyle(ButtonStyle.Danger),
  );
  const btnMsg = await ch.send({
    content: '⬇️ Once posted on Reddit, hit **Submit Task** and paste the URL.',
    components: [buttons],
  });
  if (btnMsg) sentIds.push(btnMsg.id);

  // Persist message ids onto the claim so expire/decline can wipe them.
  await Claim.updateOne(
    { _id: claim._id },
    { $set: { ticketChannelId: ch.id, ticketMessageIds: sentIds } }
  ).catch(() => {});
}

module.exports = finishClaimInTicket;
