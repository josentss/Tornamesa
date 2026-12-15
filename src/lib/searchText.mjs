// Pure text helpers for catalog search. No imports, so tests can load this file
// directly. normalizeText() must behave exactly like public.album_search_norm()
// in supabase/migrations/20261214_01_local_album_search.sql: the database
// compares the tokens produced here against text normalised there.

// Letters that do not decompose under NFD, folded the same way as the SQL side.
export const FOLD_MAP = { 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'ı': 'i', 'ħ': 'h', 'ŧ': 't',
  'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'þ': 'th' };
const FOLD_RE = /[øłđðıħŧßæœþ]/g;
const MAX_TOKENS = 6;

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(FOLD_RE, (ch) => FOLD_MAP[ch])
    // "Don't" -> "dont": people type it without the apostrophe.
    .replace(/['\u2019]/g, '')
    .replace(/&/g, ' and ')
    // Keep letters, digits and combining marks of any script (Cyrillic, CJK,
    // Hangul...). Dropping everything outside a-z would erase those titles.
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Words a local album must contain (all of them, in any order, in title or
 * artist). A single ASCII letter or digit matches almost everything, so it is
 * skipped; a single CJK character is meaningful and kept.
 */
export function searchTokens(query, max = MAX_TOKENS) {
  const seen = new Set();
  const tokens = [];
  for (const token of normalizeText(query).split(' ')) {
    if (!token || /^[a-z0-9]$/.test(token) || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
    if (tokens.length >= max) break;
  }
  return tokens;
}
