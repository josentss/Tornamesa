// Pure helpers for the profile screen. No imports, so tests can load this file directly.

// Step between Y-axis ticks: 1, 2, 5, 10, 20, 50... so there are never more than four intervals.
function niceStep(max) {
  for (let magnitude = 1; ; magnitude *= 10) {
    for (const factor of [1, 2, 5]) {
      if (max / (factor * magnitude) <= 4) return factor * magnitude;
    }
  }
}

// Y-axis ticks for the rating chart: round values (0, 10, 20...) with the top tick at or above the
// tallest bar. The old ticks added the exact maximum, so 32 was drawn on top of 30.
export function ratingTicks(max) {
  const top = Math.max(0, Math.floor(Number(max) || 0));
  if (top <= 4) return Array.from({ length: Math.max(top, 1) + 1 }, (_, i) => i);
  const step = niceStep(top);
  const ticks = [];
  for (let v = 0; v < top + step; v += step) ticks.push(v);
  return ticks;
}

// Total rated albums and the most given rating (the higher rating wins a tie).
export function ratingSummary(distribution) {
  const counts = distribution || {};
  let total = 0;
  let peak = null;
  for (let rating = 1; rating <= 10; rating += 1) {
    const count = counts[rating] || 0;
    total += count;
    if (count > 0 && (!peak || count >= peak.count)) peak = { rating, count };
  }
  return { total, peak };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12-04" -> "Dec 4"; other years keep the year. Read straight from the text, with no time
// zone conversion, so the day never shifts.
export function formatActivityDay(key, now = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(key || "");
  if (!match) return "";
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return "";
  const label = `${month} ${Number(match[3])}`;
  return Number(match[1]) === now.getFullYear() ? label : `${label}, ${match[1]}`;
}
