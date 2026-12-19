import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { activeTab, profileHref, showsTabBar } from '../src/lib/navigation.mjs';

const src = new URL('../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, src), 'utf8');
// The Wrapped cards keep their own design.
const interfaceFiles = readdirSync(src, { recursive: true })
  .filter((f) => /\.(js|jsx|css)$/.test(f) && !f.startsWith('app/api') && !f.endsWith('YearlyWrappedCards.jsx'));

test('each destination lights its own tab', () => {
  assert.equal(activeTab('/', 'ana'), 'home');
  assert.equal(activeTab('/search', 'ana'), 'search');
  assert.equal(activeTab('/diary', 'ana'), 'diary');
  assert.equal(activeTab('/Ana/diary', 'ana'), 'diary');
  assert.equal(activeTab('/discover', 'ana'), 'people');
  assert.equal(activeTab('/ana', 'Ana'), 'profile');
  assert.equal(activeTab('/ana/monthly-top', 'ana'), 'profile');
  // Someone else's pages and detail pages light nothing.
  assert.equal(activeTab('/anabel', 'ana'), null);
  assert.equal(activeTab('/album/x', 'ana'), null);
  assert.equal(activeTab('/bo', ''), null);
  assert.equal(profileHref(''), '/settings/profile');
});

test('the tab bar is only for signed-in people outside the entry screens', () => {
  assert.equal(showsTabBar('/', true), true);
  assert.equal(showsTabBar('/authentic', true), true);
  assert.equal(showsTabBar('/', false), false);
  assert.equal(showsTabBar('/auth/reset-password', true), false);
  assert.equal(showsTabBar('/onboarding', true), false);
});

test('the layout mounts the bar and floating pieces stay above it', () => {
  assert.match(read('app/layout.js'), /<TabBar \/>/);
  assert.match(read('components/TabBar.jsx'), /safe-area-inset-bottom/);
  assert.match(read('components/Toast.jsx'), /bottom-\[calc\(5rem/);
});

test('one set of tones, 12px minimum text and 16px fields', () => {
  for (const file of interfaceFiles) {
    const text = read(file);
    assert.doesNotMatch(text, /#87ceeb|#131b26|#1e293b|text-stone-500\b/i, file);
    assert.doesNotMatch(text, /text-\[([0-9]|1[01])px\]/, file);
  }
  assert.match(read('app/globals.css'), /textarea \{\s*font-size: 16px !important;/);
});

test('icon-only phone tabs keep their accessible names and reserve space below the page', () => {
  const bar = read('components/TabBar.jsx');
  assert.match(bar, /aria-label=\{label\}/);
  assert.match(bar, /aria-current=\{current === id/);
  assert.match(bar, /<NavIcon name=\{id\} className="w-\[22px\] h-\[22px\]" \/>[\s]*<\/Link>/);
  assert.match(bar, /flex h-12 px-1\.5 py-0\.5/);
  assert.match(bar, /bottom-\[calc\(0\.75rem\+env\(safe-area-inset-bottom/);
  assert.match(bar, /rounded-full border .*backdrop-blur-xl/);
  assert.match(bar, /4\.5rem\+env\(safe-area-inset-bottom/);
});
