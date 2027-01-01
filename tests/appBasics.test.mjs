import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const url = (path) => new URL(path, import.meta.url);
const read = (path) => readFileSync(url(path), 'utf8').replace(/\r\n/g, '\n');

test('the manifest installs full screen with real icons of the declared size', async () => {
  const { default: manifest } = await import('data:text/javascript,' +
    encodeURIComponent(read('../src/app/manifest.js')));
  const app = manifest();
  assert.equal(app.display, 'standalone');
  assert.equal(app.theme_color, '#0a0f16');
  assert.equal(app.shortcuts[0].url, '/search');
  assert.ok(app.icons.some((icon) => icon.purpose === 'maskable'));
  for (const icon of app.icons) {
    const png = readFileSync(url(`../public${icon.src}`));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, icon.src);
  }
  assert.ok(existsSync(url('../src/app/apple-icon.png')));
});

test('missing pages and failures show our own screen with a way out', () => {
  const missing = read('../src/app/not-found.js');
  assert.match(missing, /href="\/search"/);
  assert.match(missing, /href="\/"/);
  const failed = read('../src/app/error.js');
  assert.match(failed, /^'use client';/);
  assert.match(failed, /onClick=\{reset\}/);
  assert.match(read('../src/lib/api.js'), /failure\.status = response\.status/);
  assert.match(read('../src/app/[username]/UserProfileClient.jsx'), /Profile not found/);
  assert.match(read('../src/app/album/[id]/page.js'), /Album not found/);
});

test('profile, album and diary have loading skeletons', () => {
  for (const segment of ['[username]', 'album/[id]', 'diary']) {
    assert.ok(existsSync(url(`../src/app/${segment}/loading.js`)), segment);
  }
  assert.match(read('../src/components/Skeletons.jsx'), /role="status"/);
});

test('every pull request runs the tests from a clean install', () => {
  const workflow = read('../.github/workflows/test.yml');
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /run: npm ci\n/);
  assert.match(workflow, /run: npm test\n/);
  assert.match(workflow, /contents: read/);
});
