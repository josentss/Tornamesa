import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { needsProfile, parseArtistRequest, artistTtlMs, ARTIST_TTL_MS } from '../src/lib/artistPage.mjs';
import { collectAlbumMetadata } from '../src/lib/albumMetadata.mjs';

const ID = 'A'.repeat(22);
const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse('2026-12-04T12:00:00Z');
const row = days => ({ image_url: 'https://i.scdn.co/image/a', fetched_at: new Date(now - days * DAY).toISOString() });

test('a saved photo is trusted for 15 days, then a visit checks it again', () => {
  assert.equal(needsProfile(row(14), now), false);
  assert.equal(needsProfile(row(15), now), true);
  assert.equal(artistTtlMs({}), ARTIST_TTL_MS);
  assert.equal(artistTtlMs({ TORNAMESA_ARTIST_REFRESH_DAYS: '30' }), 30 * DAY);
  for (const bad of ['0', '91', '1.5', 'x', '']) assert.equal(artistTtlMs({ TORNAMESA_ARTIST_REFRESH_DAYS: bad }), ARTIST_TTL_MS);
});

test('a broken link is rechecked at most once a day', () => {
  assert.equal(needsProfile(row(0.5), now, true), false);
  assert.equal(needsProfile(row(1), now, true), true);
  const parse = q => parseArtistRequest(ID, new URLSearchParams(q));
  assert.equal(parse('source=profile&broken=1').broken, true);
  assert.equal('broken' in parse('source=local&broken=1'), false);
});

test('a cover link in any response refreshes the saved one; other hosts and blanks do not', () => {
  const cover = url => collectAlbumMetadata([{ id: ID, images: url === null ? [] : [{ url }] }])[0]?.fields.cover_url;
  assert.equal(cover('https://i.scdn.co/image/new'), 'https://i.scdn.co/image/new');
  for (const url of [null, '', 'http://i.scdn.co/image/a', 'https://i.scdn.co.evil.test/a']) assert.equal(cover(url), undefined);
});

test('pages handle a link that no longer loads, and the health view is server-only', () => {
  const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
  for (const file of ['../src/components/artist/ArtistHeader.jsx', '../src/components/artist/AlbumCard.jsx', '../src/app/album/%5Bid%5D/page.js']) {
    assert.match(read(file), /onError=/, file);
  }
  const sql = read('../supabase/migrations/20261205_01_backup_health.sql');
  assert.match(sql, /security_invoker = true/);
  // The view and the app must agree on when a photo is due.
  assert.equal(sql.split(`fetched_at <= now() - interval '${ARTIST_TTL_MS / DAY} days'`).length, 2);
  assert.match(sql, /REVOKE ALL ON public\.backup_health FROM PUBLIC, anon, authenticated/);
});
