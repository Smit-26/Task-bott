// Reddit URL handling: validation + normalization.
// Accepts web, old, m., share, and app-share redirect forms.

const HOSTS = new Set([
  'reddit.com',
  'www.reddit.com',
  'old.reddit.com',
  'new.reddit.com',
  'm.reddit.com',
  'np.reddit.com',
  'i.redd.it',
  'v.redd.it',
  'redd.it',
]);

function safeUrl(input) {
  if (!input || typeof input !== 'string') return null;
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { return new URL(s); } catch { return null; }
}

function isRedditUrl(input) {
  const u = safeUrl(input);
  if (!u) return false;
  return HOSTS.has(u.hostname.toLowerCase());
}

// Normalize: lowercase host -> www.reddit.com, strip tracking params,
// drop trailing slash, drop fragments. Preserve /r/<sub>/comments/<id>/.../<commentId>/
function normalizeRedditUrl(input) {
  const u = safeUrl(input);
  if (!u) return null;
  if (!HOSTS.has(u.hostname.toLowerCase())) return null;

  // redd.it/<id> -> www.reddit.com/comments/<id>
  let host = 'www.reddit.com';
  let pathname = u.pathname;
  if (u.hostname === 'redd.it') {
    const id = pathname.replace(/^\/+/, '').split('/')[0];
    if (!id) return null;
    pathname = `/comments/${id}`;
  }

  // Strip query params except permalink-relevant ones (none needed for dedup)
  pathname = pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';

  // Lowercase path; reddit IDs are case-insensitive
  pathname = pathname.toLowerCase();

  return `https://${host}${pathname}`;
}

// Extract subreddit from URL if present
function extractSubreddit(input) {
  const u = safeUrl(input);
  if (!u) return null;
  const m = u.pathname.match(/^\/r\/([a-z0-9_]+)/i);
  return m ? m[1].toLowerCase() : null;
}

module.exports = { isRedditUrl, normalizeRedditUrl, extractSubreddit };
