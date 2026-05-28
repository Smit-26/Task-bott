// Parse mega task contents. Splits on lines starting with #, ##, ### markers,
// or on a literal "---" delimiter line. Trims each entry. Empty entries dropped.
//
// Accepted delimiters:
//   ^#+\s.*$       (markdown heading line, treated as separator title — body follows)
//   ^---+$         (horizontal rule)
//
// If no delimiter found, whole text = single entry.

function parseContents(raw, { mega }) {
  const text = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  if (!mega) return [text];

  const lines = text.split('\n');
  const out = [];
  let buf = [];
  const flush = () => {
    const s = buf.join('\n').trim();
    if (s) out.push(s);
    buf = [];
  };

  for (const line of lines) {
    const isHeading = /^#{1,6}\s+\S/.test(line);
    const isHr = /^-{3,}\s*$/.test(line);
    if (isHeading || isHr) { flush(); continue; }
    buf.push(line);
  }
  flush();
  return out;
}

module.exports = { parseContents };
