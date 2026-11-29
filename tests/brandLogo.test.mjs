import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('every navigation bar uses the logo', () => {
  for (const path of [
    '../src/components/shared.jsx',
    '../src/components/home/LandingView.jsx',
    '../src/app/onboarding/layout.js',
    '../src/app/auth/layout.js',
  ]) {
    assert.match(read(path), /<Logo className=/, path);
  }
});

test('logo files are vector only, with no font dependency', () => {
  for (const name of ['wordmark', 'wordmark-light', 'icon']) {
    const svg = read(`../public/brand/tornamesa-${name}.svg`);
    assert.match(svg, /viewBox=/, name);
    assert.doesNotMatch(svg, /<text|<image|<rect/, name);
  }
});

test('every email template has the header and its action link', () => {
  const files = readdirSync(new URL('../docs/email/', import.meta.url));
  assert.equal(files.length, 5);
  for (const file of files) {
    const html = read(`../docs/email/${file}`);
    assert.match(html, /https:\/\/tornamesa\.app\/brand\/email-header\.png/, file);
    assert.match(html, /href="\{\{ \.ConfirmationURL \}\}"/, file);
  }
});
