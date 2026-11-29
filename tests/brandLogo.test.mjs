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
    assert.match(read(path), /<Logo[ />]/, path);
  }
});

test('logo files are vector only, with no font dependency', () => {
  for (const name of ['wordmark', 'wordmark-light', 'icon', 'sm', 'md', 'lg']) {
    const svg = read(`../public/brand/tornamesa-${name}.svg`);
    assert.match(svg, /viewBox=/, name);
    assert.doesNotMatch(svg, /<text|<image|<rect/, name);
  }
});

test('each variant is shown at the exact size it was drawn for', () => {
  const component = read('../src/components/Logo.jsx');
  for (const name of ['sm', 'md', 'lg']) {
    const [, width, height] = read(`../public/brand/tornamesa-${name}.svg`)
      .match(/width="(\d+)" height="(\d+)"/);
    assert.ok(component.includes(`tornamesa-${name}.svg", width: ${width}, height: ${height} }`), name);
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

test('share images draw the current wordmark instead of typed text', async () => {
  const master = read('../public/brand/tornamesa-wordmark.svg');
  const { shareLogo } = await import('data:text/javascript,' +
    encodeURIComponent(read('../src/lib/shareLogo.js')));
  const logo = shareLogo('#f0f9ff');
  const drawn = decodeURIComponent(logo.src);
  const shapes = (svg) => svg.slice(svg.indexOf('>') + 1);
  assert.equal(shapes(drawn), shapes(master), 'src/lib/shareLogo.js is out of date');
  assert.ok(logo.width > logo.height * 6);
  for (const path of ['../src/components/yearly/YearlyWrappedCards.jsx', '../src/lib/monthlyWrappedImage.js']) {
    assert.match(read(path), /shareLogo\(theme\.text\)/, path);
  }
});
