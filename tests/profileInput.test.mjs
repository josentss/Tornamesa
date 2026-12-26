import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWebsite, parseAvatarUrl, parseFavoriteAlbums } from '../src/lib/profileInput.mjs';

test('website accepts http(s) and completes bare domains', () => {
  assert.equal(parseWebsite('https://example.com/a').value, 'https://example.com/a');
  assert.equal(parseWebsite('example.com').value, 'https://example.com/');
  assert.equal(parseWebsite('example.com:8080').value, 'https://example.com:8080/');
  assert.equal(parseWebsite('   ').value, null);
});

test('website rejects other schemes and disguised links', () => {
  for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)',
    'data:text/html,x', 'mailto:a@b.com', 'https://user:pw@example.com', 'hello world', 'localhost']) {
    assert.equal(parseWebsite(bad).ok, false, bad);
  }
});

test('avatar must be an app upload unless unchanged', () => {
  const good = 'https://res.cloudinary.com/ctgcewhd/image/upload/v1/a.jpg';
  assert.equal(parseAvatarUrl(good).value, good);
  assert.equal(parseAvatarUrl('https://evil.example/pixel.gif').ok, false);
  assert.equal(parseAvatarUrl('https://res.cloudinary.com/other/image/upload/a.jpg').ok, false);
  assert.equal(parseAvatarUrl(`${good.replace('v1/a.jpg', '')}../../../other/x.jpg`).ok, false);
  assert.equal(parseAvatarUrl('https://old.example/a.png', 'https://old.example/a.png').ok, true);
});

test('favorite albums are capped and stripped to known fields', () => {
  const album = { id: 'a'.repeat(22), title: 'T', artist: 'A', coverUrl: 'https://i.scdn.co/image/x', extra: 1 };
  const out = parseFavoriteAlbums([album, null, { id: '../x' }, album, album, album]);
  assert.equal(out.length, 3);
  assert.deepEqual(Object.keys(out[0]), ['id', 'title', 'artist', 'coverUrl']);
  assert.equal(parseFavoriteAlbums([{ ...album, coverUrl: 'https://evil.example/x' }])[0].coverUrl, null);
});
