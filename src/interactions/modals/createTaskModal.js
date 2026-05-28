const dayjs = require('dayjs');
const TaskService = require('../../services/TaskService');
const broadcast = require('../../services/BroadcastService');
const { parseDuration } = require('../../utils/duration');
const { isModerator } = require('../../middleware/permissions');

// customId format: createTaskModal:<type>:<mega 0|1>
module.exports = {
  async execute(interaction) {
    if (!isModerator(interaction.member)) {
      return interaction.reply({ content: 'Mod only.', ephemeral: true });
    }
    const [, type, megaFlag] = interaction.customId.split(':');
    const mega = megaFlag === '1';

    await interaction.deferReply({ ephemeral: true });

    const subreddit = interaction.fields.getTextInputValue('subreddit').trim().replace(/^r\//i, '');
    const redditUrl = interaction.fields.getTextInputValue('redditUrl').trim();
    const meta = interaction.fields.getTextInputValue('meta').trim();
    const instructions = interaction.fields.getTextInputValue('instructions')?.trim() || '';
    const contentsRaw = interaction.fields.getTextInputValue('contents');

    // Parse meta: "slots [ | expiry ] [ | payOverride ]"
    // expiry blank/"-" → open-ended (null). Otherwise parsed via parseDuration.
    const parts = meta.split('|').map((s) => s.trim());
    if (!parts.length) throw new Error('meta must include slots count');
    const totalSlots = parseInt(parts[0], 10);
    let expiresAt = null;
    const rawExpiry = parts[1] || '';
    if (rawExpiry && rawExpiry !== '-') {
      const ms = parseDuration(rawExpiry);
      if (!ms) throw new Error('Bad expiry duration. Use e.g. 2h, 1d, or leave blank for open-ended.');
      expiresAt = dayjs().add(ms, 'millisecond').toDate();
    }
    const payOverride = parts[2] ? Number(parts[2]) : null;

    const task = await TaskService.createTask(
      {
        type, mega, subreddit, redditUrl, instructions,
        expiresAt, totalSlots,
        payOverride: Number.isFinite(payOverride) ? payOverride : null,
        contentsRaw,
        restrictRecentSubreddit: true,
      },
      interaction.user.id,
    );

    await broadcast.broadcast(interaction.client, task);
    await interaction.editReply({ content: `✅ Task **${task.taskCode}** broadcast.` });
  },
};
