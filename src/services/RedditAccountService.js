const { RedditAccount } = require('../models');

async function addAccount(discordId, redditUsername, note) {
  const u = redditUsername.replace(/^u\//i, '').toLowerCase().trim();
  if (!/^[a-z0-9_-]{3,20}$/.test(u)) throw new Error('Invalid Reddit username.');
  const existing = await RedditAccount.findOne({ redditUsername: u });
  if (existing) {
    if (existing.discordId !== discordId) throw new Error('That Reddit account is already linked to another Discord user.');
    if (existing.active) throw new Error('You already added this account.');
    existing.active = true; existing.note = note || existing.note;
    await existing.save();
    return existing;
  }
  return RedditAccount.create({ discordId, redditUsername: u, note, active: true });
}

async function removeAccount(discordId, redditUsername) {
  const u = redditUsername.replace(/^u\//i, '').toLowerCase().trim();
  const acc = await RedditAccount.findOne({ redditUsername: u, discordId });
  if (!acc) throw new Error('Account not found for you.');
  acc.active = false;
  await acc.save();
  return acc;
}

async function listAccounts(discordId) {
  return RedditAccount.find({ discordId, active: true }).sort({ createdAt: 1 });
}

async function findByUsername(redditUsername) {
  const u = redditUsername.replace(/^u\//i, '').toLowerCase().trim();
  return RedditAccount.findOne({ redditUsername: u });
}

module.exports = { addAccount, removeAccount, listAccounts, findByUsername };
