const { Submission, PaymentRecord } = require('../models');
const sheets = require('./SheetsService');
const logger = require('../utils/logger');

const UA = 'discord-task-bot/1.0 (live-status-check)';

// Convert any reddit URL to its .json form
function jsonUrlFor(url) {
  // strip trailing slash, drop query
  let clean = url.split('?')[0].replace(/\/+$/, '');
  return clean + '.json';
}

// Classify Reddit JSON response.
// For posts: response is an array [postListing, commentListing] OR sometimes single listing.
// For comments: similar; the comment we care about is in the second listing.
// We do a best-effort scan of all 'children' to find a node whose body/text contains
// '[removed]' / '[deleted]' or has removed_by_category set.
function classify(json) {
  let removedBy = null;
  let bodyText = null;

  const listings = Array.isArray(json) ? json : [json];
  for (const listing of listings) {
    const kids = listing?.data?.children;
    if (!Array.isArray(kids)) continue;
    for (const c of kids) {
      const d = c?.data;
      if (!d) continue;
      if (d.removed_by_category) removedBy = d.removed_by_category;
      if (d.body) bodyText = d.body;
      else if (d.selftext) bodyText = d.selftext;
    }
  }

  if (removedBy) {
    if (removedBy === 'deleted') return 'removed';        // author deleted
    if (removedBy === 'author') return 'removed';
    return 'filtered';                                    // moderator / automod / reddit
  }
  if (bodyText === '[removed]') return 'filtered';
  if (bodyText === '[deleted]') return 'removed';
  return 'live';
}

async function checkSubmission(submissionId) {
  const sub = await Submission.findById(submissionId);
  if (!sub) return null;
  if (sub.liveStatus !== 'unchecked') return sub;

  const url = jsonUrlFor(sub.submissionUrl);
  let outcome = 'unchecked';
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 404) {
      outcome = 'removed';
    } else if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    } else {
      const json = await res.json();
      outcome = classify(json);
    }
  } catch (err) {
    logger.warn({ err, submissionId }, 'live check fetch failed');
    sub.liveCheckAttempts = (sub.liveCheckAttempts || 0) + 1;
    await sub.save();
    return sub;
  }

  sub.liveStatus = outcome;
  sub.liveCheckedAt = new Date();
  sub.liveCheckAttempts = (sub.liveCheckAttempts || 0) + 1;
  if (outcome === 'live') sub.paymentStatus = 'pending';
  else sub.paymentStatus = 'unpayable';
  await sub.save();

  // PaymentRecord follow-through
  const pr = await PaymentRecord.findOne({ submissionId: sub._id });
  if (pr) {
    pr.status = outcome === 'live' ? 'pending' : 'void';
    await pr.save();
  }

  // Submissions sheet col M (Live Status)
  if (sub.sheetRow) {
    await sheets.updateLiveStatus(sub.sheetRow, outcome).catch(() => {});
  }

  return sub;
}

module.exports = { checkSubmission };
