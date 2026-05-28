// Parse durations like "2h", "45m", "1d", "1h30m". Returns ms or null.
function parseDuration(s) {
  if (!s || typeof s !== 'string') return null;
  const re = /(\d+)\s*(d|h|m|s)/gi;
  let total = 0; let matched = false; let m;
  while ((m = re.exec(s)) !== null) {
    matched = true;
    const n = parseInt(m[1], 10);
    const unit = m[2].toLowerCase();
    total += n * ({ d: 86400000, h: 3600000, m: 60000, s: 1000 }[unit]);
  }
  return matched ? total : null;
}

module.exports = { parseDuration };
