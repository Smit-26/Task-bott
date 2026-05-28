const crypto = require('crypto');

// short human-friendly task code
function taskCode() {
  return 'T-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

module.exports = { taskCode };
