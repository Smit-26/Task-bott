const { StringSelectMenuBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { isVerified } = require('../../middleware/permissions');
const cooldown = require('../../middleware/cooldown');
const { Task, Claim, RedditAccount, User } = require('../../models');
const TaskService = require('../../services/TaskService');
const broadcast = require('../../services/BroadcastService');
const config = require('../../config');

// Helper — run the full ticket post-claim flow used by claimAccount select.
// Imported here to share with the auto-claim shortcut for single-account users.
const finishClaimInTicket = require('../../utils/ticketClaimDelivery');

module.exports = {
  async execute(interaction) {
    const [, taskId] = interaction.customId.split(':');

    if (!isVerified(interaction.member)) {
      return interaction.reply({ content: '❌ You need the verified role to claim tasks.', ephemeral: true });
    }

    // Anti-rapid-click guard (5s).
    const rapid = cooldown.check(`claim-click:${interaction.user.id}`, config.timings.claimButtonCooldown);
    if (rapid > 0) return interaction.reply({ content: `Slow down — wait ${rapid}s.`, ephemeral: true });

    // Per-user rate-limit between successful claims (default 5 min).
    const rateKey = `claim-rate:${interaction.user.id}`;
    const rateWait = cooldown.check(rateKey, 0); // peek, do not set
    if (rateWait > 0) {
      return interaction.reply({
        content: `⏳ You just claimed a task. Wait ${rateWait}s before claiming another.`,
        ephemeral: true,
      });
    }

    const task = await Task.findById(taskId);
    if (!task) return interaction.reply({ content: 'Task missing.', ephemeral: true });
    if (task.status !== 'open') return interaction.reply({ content: 'Task no longer open.', ephemeral: true });
    if (task.claimedCount >= task.totalSlots) return interaction.reply({ content: 'No slots left.', ephemeral: true });

    const already = await Claim.findOne({ taskId, discordId: interaction.user.id, status: 'active' });
    if (already) return interaction.reply({ content: 'You already have an active claim on this task.', ephemeral: true });

    const userDoc = await User.findOne({ discordId: interaction.user.id });
    if (!userDoc?.ticketChannelId) {
      return interaction.reply({
        content: 'Register your ticket first: run `/set-ticket` inside your ticket channel.',
        ephemeral: true,
      });
    }

    const accounts = await RedditAccount.find({
      discordId: interaction.user.id,
      active: true,
      verificationStatus: 'approved',
    });
    if (!accounts.length) {
      return interaction.reply({
        content: 'No verified Reddit accounts. Run `/verify-account` inside your ticket.',
        ephemeral: true,
      });
    }

    // Filter out accounts already used on ANY task targeting the same Reddit post URL.
    // Covers: re-claiming same task, campaign comments sharing the post URL, OP using same account on own post.
    const sameUrlTasks = await Task.find({ redditUrl: task.redditUrl }).select('_id').lean();
    const sameUrlIds = sameUrlTasks.map((t) => t._id);
    const usedOnPost = new Set(
      await Claim.find({
        taskId: { $in: sameUrlIds },
        status: { $in: ['active', 'submitted'] },
        accountPending: { $ne: true },
      }).distinct('redditUsername')
    );

    const eligible = accounts.filter((a) => !usedOnPost.has(a.redditUsername));
    if (!eligible.length) {
      return interaction.reply({
        content: 'All your verified accounts already used on this Reddit post.',
        ephemeral: true,
      });
    }

    // ---------- Reserve the slot atomically. From this point the slot is locked for this user.
    let reservation;
    try {
      reservation = await TaskService.reserveSlot({
        taskId, discordId: interaction.user.id,
      });
    } catch (err) {
      return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }

    // Slot is now full? Single-slot fully claimed → schedule the "Claimed by" announce after finalize.
    // We DO NOT touch the broadcast yet (still pending — user may abandon and we'd want it back).

    // ---------- Auto-finalize if user has exactly one eligible account.
    if (eligible.length === 1) {
      const onlyAcc = eligible[0].redditUsername;
      let finalized;
      try {
        finalized = await TaskService.finalizeClaim({
          claimId: reservation.claim._id,
          discordId: interaction.user.id,
          redditUsername: onlyAcc,
        });
      } catch (err) {
        await TaskService.cancelReservation(reservation.claim._id, interaction.user.id).catch(() => {});
        await broadcast.refresh(interaction.client, reservation.task._id).catch(() => {});
        return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }

      // Lock the rate cooldown — 5 min until next claim.
      cooldown.check(rateKey, config.timings.claimRateCooldownMinutes * 60);

      // Public ephemeral ack.
      await interaction.reply({
        content: `✅ Task **${finalized.task.taskCode}** claimed with **u/${onlyAcc}** — check your ticket.`,
        ephemeral: true,
      });

      // Post task content into ticket + handle broadcast lifecycle (announce / refresh).
      await finishClaimInTicket({
        client: interaction.client,
        user: interaction.user,
        member: interaction.member,
        guild: interaction.guild,
        task: finalized.task,
        content: finalized.content,
        claim: finalized.claim,
      });
      return;
    }

    // ---------- More than one eligible account — send picker as ephemeral reply right here.
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`claimAccount:${reservation.claim._id}`)
      .setPlaceholder('Pick a Reddit account')
      .addOptions(eligible.slice(0, 25).map((a) => ({ label: `u/${a.redditUsername}`, value: a.redditUsername })));

    const cancelBtn = new ButtonBuilder()
      .setCustomId(`claimCancel:${reservation.claim._id}`)
      .setLabel('Cancel')
      .setStyle(ButtonStyle.Secondary);

    const reserveEmbed = new EmbedBuilder()
      .setTitle('🔒 Slot Reserved')
      .setColor(0xf1c40f)
      .setDescription(`Slot locked for you on **${reservation.task.taskCode}**. Pick a Reddit account to confirm.`)
      .addFields(
        { name: 'Subreddit', value: `r/${reservation.task.subreddit}`, inline: true },
        { name: 'Type', value: `${reservation.task.type}${reservation.task.mega ? ' (mega)' : ''}`, inline: true },
      )
      .setFooter({ text: `Pick within ${config.timings.reservationSeconds}s or the slot auto-releases.` });

    return interaction.reply({
      content: `<@${interaction.user.id}>`,
      embeds: [reserveEmbed],
      components: [
        new ActionRowBuilder().addComponents(menu),
        new ActionRowBuilder().addComponents(cancelBtn),
      ],
      ephemeral: true,
    });
  },
};
