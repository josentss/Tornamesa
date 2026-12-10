// Pure helpers for review votes, sorting, folding and dates.
// Plain .mjs so the page, the API and the tests all share the same rules.

// The only values the API accepts: 1 up, -1 down, 0 clears the vote.
export function parseVote(value) {
  return value === 1 || value === -1 || value === 0 ? value : null;
}

// Pressing the arrow you already pressed clears the vote.
export function nextVote(current, pressed) {
  if (pressed !== 1 && pressed !== -1) return current === -1 || current === 1 ? current : 0;
  return current === pressed ? 0 : pressed;
}

// Score after changing my vote from `myVote` to `target`.
export function applyVote({ score = 0, myVote = 0 } = {}, target) {
  return { score: score - myVote + target, myVote: target };
}

export function formatScore(score) {
  return String(Number.isFinite(score) ? score : 0);
}

function time(review) {
  const t = Date.parse(review?.createdAt);
  return Number.isNaN(t) ? 0 : t;
}

// Never mutates. "helpful" is the net score, newest first on ties.
export function sortReviews(reviews, mode) {
  const list = [...(reviews || [])];
  const recent = (a, b) => time(b) - time(a) || Number(b.id) - Number(a.id) || 0;
  if (mode === 'helpful') {
    return list.sort((a, b) => (b.voteScore || 0) - (a.voteScore || 0) || recent(a, b));
  }
  return list.sort(recent);
}

// Long reviews fold to four lines with a Read more control. The limits leave
// short reviews alone, so nothing folds to hide less than a line.
export function shouldCollapse(text) {
  return typeof text === 'string' && (text.length > 500 || text.split('\n').length > 6);
}

export function formatReviewDate(value, timeZone) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  });
}
