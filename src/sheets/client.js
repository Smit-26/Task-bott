const { google } = require('googleapis');
const config = require('../config');
const logger = require('../utils/logger');
const { getManagedTabs } = require('./tabs');
const { applyStyling } = require('./styling');

let sheetsApi = null;

async function initSheets() {
  if (!config.sheets.sheetId || !config.sheets.serviceAccountEmail) {
    logger.warn('Sheets disabled — missing credentials');
    return null;
  }
  const auth = new google.auth.JWT(
    config.sheets.serviceAccountEmail,
    null,
    config.sheets.privateKey,
    ['https://www.googleapis.com/auth/spreadsheets']
  );
  await auth.authorize();
  sheetsApi = google.sheets({ version: 'v4', auth });
  await ensureHeader();
  await ensureTabs();
  try {
    await applyStyling(sheetsApi, config.sheets.sheetId);
  } catch (err) {
    logger.warn({ err }, 'sheet styling failed (cosmetic, ignored)');
  }
  logger.info('sheets connected');
  return sheetsApi;
}

const HEADER = [
  'Task ID', 'Task Type', 'Mega Task ID', 'Subreddit', 'Original Reddit URL',
  'Assigned Content', 'Discord Username', 'Discord User ID', 'Reddit Username',
  'Submission URL', 'Submission Timestamp', 'Current Status', 'Live Status',
  'Payment Status', 'Pay Amount', 'Moderator Notes',
];

async function ensureHeader() {
  if (!sheetsApi) return;
  const range = `${config.sheets.tab}!A1:P1`;
  const r = await sheetsApi.spreadsheets.values.get({ spreadsheetId: config.sheets.sheetId, range });
  const have = r.data.values?.[0] || [];
  if (have.length < HEADER.length) {
    await sheetsApi.spreadsheets.values.update({
      spreadsheetId: config.sheets.sheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: { values: [HEADER] },
    });
  }
}

// Create any managed tab (Tasks_Input, Tasks mirror) that doesn't yet exist,
// and ensure its header row is in place.
async function ensureTabs() {
  if (!sheetsApi) return;
  const meta = await sheetsApi.spreadsheets.get({ spreadsheetId: config.sheets.sheetId });
  const existing = new Set((meta.data.sheets || []).map((s) => s.properties.title));

  for (const tab of getManagedTabs()) {
    if (!existing.has(tab.name)) {
      await sheetsApi.spreadsheets.batchUpdate({
        spreadsheetId: config.sheets.sheetId,
        requestBody: { requests: [{ addSheet: { properties: { title: tab.name, gridProperties: { frozenRowCount: 1 } } } }] },
      });
      logger.info({ tab: tab.name }, 'created sheet tab');
    }
    // Always ensure header (idempotent)
    const range = `${tab.name}!A1:${columnLetter(tab.headers.length)}1`;
    const r = await sheetsApi.spreadsheets.values.get({ spreadsheetId: config.sheets.sheetId, range });
    const have = r.data.values?.[0] || [];
    if (have.length < tab.headers.length) {
      await sheetsApi.spreadsheets.values.update({
        spreadsheetId: config.sheets.sheetId,
        range,
        valueInputOption: 'RAW',
        requestBody: { values: [tab.headers] },
      });
    }
  }
}

function columnLetter(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function getSheets() { return sheetsApi; }
function getHeader() { return HEADER; }

module.exports = { initSheets, getSheets, getHeader, ensureTabs, columnLetter };
