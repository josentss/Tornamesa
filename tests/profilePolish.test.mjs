import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { ratingTicks, ratingSummary, formatActivityDay } = await import('data:text/javascript,' +
  encodeURIComponent(read('../src/lib/profileFormat.js')));

test('rating chart ticks are round, evenly spaced and reach the tallest bar', () => {
  assert.deepEqual(ratingTicks(0), [0, 1]);
  assert.deepEqual(ratingTicks(3), [0, 1, 2, 3]);
  assert.deepEqual(ratingTicks(5), [0, 2, 4, 6]);
  assert.deepEqual(ratingTicks(17), [0, 5, 10, 15, 20]);
  // 32 and 30 used to be drawn on top of each other.
  assert.deepEqual(ratingTicks(32), [0, 10, 20, 30, 40]);
  for (const max of [1, 4, 5, 9, 26, 32, 99, 100, 250, 1234]) {
    const ticks = ratingTicks(max);
    const step = ticks[1] - ticks[0];
    assert.ok(ticks[ticks.length - 1] >= max, `top tick covers ${max}`);
    assert.ok(ticks.length <= 6, `few ticks for ${max}`);
    ticks.forEach((t, i) => assert.equal(t, i * step));
  }
});

test('rating summary finds the total and the most given rating', () => {
  assert.deepEqual(ratingSummary({}), { total: 0, peak: null });
  assert.deepEqual(ratingSummary({ 7: 3, 8: 32, 9: 22 }), { total: 57, peak: { rating: 8, count: 32 } });
  assert.equal(ratingSummary({ 5: 4, 9: 4 }).peak.rating, 9);
});

test('activity days read from the text, without moving across time zones', () => {
  const now = new Date(2026, 11, 8, 12);
  assert.equal(formatActivityDay('2026-12-04', now), 'Dec 4');
  assert.equal(formatActivityDay('2026-01-31T23:59:59Z', now), 'Jan 31');
  assert.equal(formatActivityDay('2025-03-09', now), 'Mar 9, 2025');
  assert.equal(formatActivityDay('', now), '');
  assert.equal(formatActivityDay('2026-13-01', now), '');
});

test('profile components use the shared helpers and keep their behavior', () => {
  const chart = read('../src/components/profile/RatingChart.jsx');
  assert.match(chart, /from "@\/lib\/profileFormat"/);
  assert.doesNotMatch(chart, /buildYTicks/);
  assert.match(chart, /\/reviews\?rating=/);
  assert.match(chart, /role: "link"/);
  const feed = read('../src/components/profile/ActivityFeed.jsx');
  assert.match(feed, /formatActivityDay\(act\.date\)/);
  assert.match(feed, /act\.count > 1/);
});
