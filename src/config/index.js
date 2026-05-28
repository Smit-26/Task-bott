require('dotenv').config();

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
const bool = (v, d = false) => (v === undefined ? d : /^(true|1|yes)$/i.test(v));

const config = {
  env: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',

  discord: {
    token: process.env.DISCORD_TOKEN,
    clientId: process.env.DISCORD_CLIENT_ID,
    guildId: process.env.DISCORD_GUILD_ID,
    taskChannelId: process.env.TASK_CHANNEL_ID,
    logChannelId: process.env.LOG_CHANNEL_ID,
    verifiedRoleId: process.env.VERIFIED_ROLE_ID,
    modRoleId: process.env.MOD_ROLE_ID,
    adminRoleId: process.env.ADMIN_ROLE_ID,
    ticketCategoryId: process.env.TICKET_CATEGORY_ID,
  },

  mongo: { uri: process.env.MONGO_URI },

  redis: {
    enabled: bool(process.env.USE_REDIS, false),
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  sheets: {
    sheetId: process.env.GOOGLE_SHEET_ID,
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    tab: process.env.GOOGLE_SHEET_TAB || 'Submissions',
    bulkInputTab: process.env.SHEETS_BULK_INPUT_TAB
      || process.env.SHEETS_TASKS_INPUT_TAB
      || 'Bulk_Input',
    campaignsInputTab: process.env.SHEETS_CAMPAIGNS_INPUT_TAB || 'Campaigns_Input',
    campaignsMirrorTab: process.env.SHEETS_CAMPAIGNS_TAB || 'Campaigns',
    tasksMirrorTab: process.env.SHEETS_TASKS_TAB || 'Tasks',
    // Deprecated alias kept for backwards compat — read via bulkInputTab above.
    tasksInputTab: process.env.SHEETS_BULK_INPUT_TAB
      || process.env.SHEETS_TASKS_INPUT_TAB
      || 'Bulk_Input',
  },

  pay: {
    post: num(process.env.PAY_POST, 0.3),
    comment: num(process.env.PAY_COMMENT, 0.15),
    reply: num(process.env.PAY_REPLY, 0.15),
  },

  timings: {
    claimExpiryMinutes: num(process.env.CLAIM_EXPIRY_MINUTES, 120), // legacy fallback
    claimExpiry: {
      post: num(process.env.CLAIM_TIMEOUT_POST_MINUTES, 20),
      comment: num(process.env.CLAIM_TIMEOUT_COMMENT_MINUTES, 15),
      reply: num(process.env.CLAIM_TIMEOUT_REPLY_MINUTES, 15),
    },
    liveCheckAfterHours: num(process.env.LIVE_CHECK_AFTER_HOURS, 168), // 7 days
    pingModCooldown: num(process.env.PING_MOD_COOLDOWN_SECONDS, 300),
    claimButtonCooldown: num(process.env.CLAIM_BUTTON_COOLDOWN_SECONDS, 5),
    claimRateCooldownMinutes: num(process.env.CLAIM_RATE_COOLDOWN_MINUTES, 5),
    reservationSeconds: num(process.env.CLAIM_RESERVATION_SECONDS, 90),
    subredditRecentHours: num(process.env.SUBREDDIT_RECENT_WINDOW_HOURS, 24),
    claimReminderMinutesBefore: num(process.env.CLAIM_REMINDER_MINUTES_BEFORE, 5),
  },

  campaigns: {
    defaultCommentIntervalMinutes: num(process.env.CAMPAIGN_COMMENT_INTERVAL_MINUTES, 10),
  },

  rules: {
    enforceSubredditRecent: bool(process.env.ENFORCE_SUBREDDIT_RECENT, true),
  },
};

module.exports = config;
