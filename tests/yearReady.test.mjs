import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { announcedYear } = await import('data:text/javascript,' +
  encodeURIComponent(read('../src/lib/yearReady.js')));

test('the year is announced from January 1st at the viewer midnight', () => {
  const at = (iso, zone) => announcedYear(new Date(iso), zone);
  // December is still being logged: nothing to announce yet.
  assert.equal(at('2026-12-01T12:00:00Z', 'UTC'), null);
  assert.equal(at('2026-12-31T23:59:59Z', 'UTC'), null);
  assert.equal(at('2027-01-01T00:00:00Z', 'UTC'), 2026);
  assert.equal(at('2027-01-31T12:00:00Z', 'UTC'), 2026);
  assert.equal(at('2027-02-01T12:00:00Z', 'UTC'), null);
  // Midnight in Caracas is 04:00 UTC.
  assert.equal(at('2027-01-01T03:59:59Z', 'America/Caracas'), null);
  assert.equal(at('2027-01-01T04:00:00Z', 'America/Caracas'), 2026);
  assert.equal(at('2026-12-31T23:30:00Z', 'Europe/Madrid'), 2026);
});

test('the dashboard card needs listens and can be dismissed', () => {
  const card = read('../src/components/home/YearReadyCard.jsx');
  assert.match(card, /listens > 0/);
  assert.match(card, /localStorage\.setItem/);
  assert.match(card, /aria-label="Dismiss"/);
  assert.match(read('../src/components/home/DashboardView.jsx'), /<YearReadyCard username=\{username\} \/>/);
});
