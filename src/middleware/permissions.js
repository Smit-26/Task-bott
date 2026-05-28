const config = require('../config');

function hasRole(member, roleId) {
  if (!roleId) return false;
  return member?.roles?.cache?.has(roleId);
}

function isVerified(member) { return hasRole(member, config.discord.verifiedRoleId); }
function isModerator(member) { return hasRole(member, config.discord.modRoleId) || hasRole(member, config.discord.adminRoleId); }
function isAdmin(member) { return hasRole(member, config.discord.adminRoleId); }

module.exports = { isVerified, isModerator, isAdmin };
