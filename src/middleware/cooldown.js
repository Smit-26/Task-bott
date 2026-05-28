// In-memory cooldown buckets. For multi-instance use Redis.
const buckets = new Map(); // key -> expiresAt

function check(key, ttlSeconds) {
  const now = Date.now();
  const exp = buckets.get(key);
  if (exp && exp > now) return Math.ceil((exp - now) / 1000);
  buckets.set(key, now + ttlSeconds * 1000);
  return 0;
}

function clear(key) { buckets.delete(key); }

// Periodic cleanup
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v <= now) buckets.delete(k);
}, 60_000).unref();

module.exports = { check, clear };
