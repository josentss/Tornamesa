import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { announcedYear } = await import('data:text/javascript,' +
  encodeURIComponent(read('../src/lib/yearReady.js')));

test('the year is announced in December and January, in the viewer time zone', () => {
  assert.equal(announcedYear(new Date('2026-12-15T12:00:00Z'), 'UTC'), 2026);
  assert.equal(announcedYear(new Date('2027-01-10T12:00:00Z'), 'UTC'), 2026);
  assert.equal(announcedYear(new Date('2026-11-15T12:00:00Z'), 'UTC'), null);
  assert.equal(announcedYear(new Date('2027-02-01T12:00:00Z'), 'UTC'), null);
  // 02:00 UTC on December 1st is still November in Caracas.
  assert.equal(announcedYear(new Date('2026-12-01T02:00:00Z'), 'America/Caracas'), null);
  assert.equal(announcedYear(new Date('2026-12-01T02:00:00Z'), 'Europe/Madrid'), 2026);
});

test('the dashboard card needs listens and can be dismissed', () => {
  const card = read('../src/components/home/YearReadyCard.jsx');
  assert.match(card, /listens > 0/);
  assert.match(card, /localStorage\.setItem/);
  assert.match(card, /aria-label="Dismiss"/);
  assert.match(read('../src/components/home/DashboardView.jsx'), /<YearReadyCard username=\{username\} \/>/);
});
