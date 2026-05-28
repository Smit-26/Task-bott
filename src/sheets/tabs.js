// Single source of truth for non-Submissions Sheet tabs.
// Submissions tab schema lives in src/sheets/client.js (HEADER) for historical reasons.

const config = require('../config');

const BULK_INPUT_HEADERS = [
  'type', 'mega', 'subreddit', 'redditUrl', 'instructions',
  'totalSlots', 'payOverride', 'releaseAt', 'claimTimeoutMinutes',
  'contents', 'status', 'taskCode', 'importedAt',
];

const TASKS_MIRROR_HEADERS = [
  'taskCode', 'type', 'mega', 'subreddit', 'redditUrl',
  'status', 'totalSlots', 'claimedCount', 'submittedCount',
  'createdAt', 'releaseAt', 'expiresAt', 'broadcastMessageLink',
  'campaignCode', 'campaignRole',
];

const CAMPAIGNS_INPUT_HEADERS = [
  'subreddit', 'postUrl', 'postInstructions', 'postPayOverride',
  'commentCount', 'commentInstructions', 'commentPayOverride', 'commentIntervalMinutes',
  'commentContents', 'releaseAt',
  'status', 'campaignCode', 'taskCodes', 'importedAt',
];

const CAMPAIGNS_MIRROR_HEADERS = [
  'campaignCode', 'subreddit', 'status', 'commentIntervalMinutes',
  'postTaskCode', 'postStatus', 'postSubmittedAt', 'postUrl',
  'commentTaskCodes', 'commentsSubmittedCount', 'commentsTotalSlots',
  'createdAt', 'broadcastLinks',
];

// Bulk_Input column letter shortcuts (1-indexed: A=1)
const BI_STATUS_COL = 'K';      // 11th
const BI_TASKCODE_COL = 'L';    // 12th
const BI_IMPORTED_AT_COL = 'M'; // 13th

// Campaigns_Input column letter shortcuts
const CI_STATUS_COL = 'K';      // 11th
const CI_CAMPAIGNCODE_COL = 'L';// 12th
const CI_TASKCODES_COL = 'M';   // 13th
const CI_IMPORTED_AT_COL = 'N'; // 14th

function bulkInputTabName()       { return config.sheets.bulkInputTab; }
function campaignsInputTabName()  { return config.sheets.campaignsInputTab; }
function tasksMirrorTabName()     { return config.sheets.tasksMirrorTab; }
function campaignsMirrorTabName() { return config.sheets.campaignsMirrorTab; }

function getManagedTabs() {
  return [
    { name: bulkInputTabName(),       headers: BULK_INPUT_HEADERS },
    { name: campaignsInputTabName(),  headers: CAMPAIGNS_INPUT_HEADERS },
    { name: tasksMirrorTabName(),     headers: TASKS_MIRROR_HEADERS },
    { name: campaignsMirrorTabName(), headers: CAMPAIGNS_MIRROR_HEADERS },
  ];
}

module.exports = {
  BULK_INPUT_HEADERS,
  TASKS_MIRROR_HEADERS,
  CAMPAIGNS_INPUT_HEADERS,
  CAMPAIGNS_MIRROR_HEADERS,
  BI_STATUS_COL, BI_TASKCODE_COL, BI_IMPORTED_AT_COL,
  CI_STATUS_COL, CI_CAMPAIGNCODE_COL, CI_TASKCODES_COL, CI_IMPORTED_AT_COL,
  bulkInputTabName,
  campaignsInputTabName,
  tasksMirrorTabName,
  campaignsMirrorTabName,
  getManagedTabs,
};
