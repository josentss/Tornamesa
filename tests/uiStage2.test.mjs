import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = new URL('../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, src), 'utf8');

test('home sections keep the agreed order', () => {
  const text = read('components/home/DashboardView.jsx');
  const order = ['title="This month"', 'title="Friends activity"', '<OnThisDay', 'title="To listen"', 'title="Your recent activity"', 'title="Reviews from friends"'];
  const at = order.map((marker) => text.indexOf(marker));
  assert.ok(at.every((i) => i >= 0), 'every section is present');
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'sections are in order');
  // Wide screens show six covers in every row of covers.
  assert.match(text, /friendsGrouped\.slice\(0, 6\)/);
  assert.match(text, /\(monthlyTop \|\| \[\]\)\.slice\(0, 6\)/);
});

test('profile has Activity, Reviews and Lists tabs and keeps the privacy rules', () => {
  const client = read('app/[username]/UserProfileClient.jsx');
  for (const label of ['"Activity"', '"Reviews"', '"Lists"']) assert.ok(client.includes(`label: ${label}`), label);
  assert.match(client, /canShowActivity && \{ id: "activity"/);
  assert.match(client, /isPrivateLocked \?/);
});

test('settings gear and Compare only appear on your own profile', () => {
  const header = read('components/profile/ProfileHeaderCard.jsx');
  assert.equal((header.match(/isOwner && /g) || []).length >= 2, true);
  assert.match(read('components/profile/ProfileShortcuts.jsx'), /\.\.\.\(isOwner \? \[\["compare"/);
});

test('rating chart sits in Reviews on phones and in the side column on wide screens', () => {
  const tabs = read('components/profile/ProfileTabsPanel.jsx');
  assert.match(tabs, /md:hidden mt-6 p-4/);
  assert.match(tabs, /hidden md:block w-full lg:w-\[300px\]/);
});

test('shapes stay serious: no large radii outside the wrapped cards', async () => {
  const { execSync } = await import('node:child_process');
  const out = execSync(`grep -rlE "rounded-(\\\\[(20|15|14|13|12)px\\\\]|2xl|3xl)" . || true`, { cwd: new URL('../src/', import.meta.url), encoding: 'utf8' });
  const files = out.split('\n').filter(Boolean).filter((f) => !/YearlyWrappedCards|\/api\//.test(f));
  assert.deepEqual(files, []);
});

test('profile keeps counters and tops in one panel, the footer is plain and covers show about two and a half', () => {
  assert.match(read('components/profile/ProfileHeaderCard.jsx'), /<ProfileShortcuts/);
  assert.doesNotMatch(read('components/profile/ProfileTabsPanel.jsx'), /ProfileShortcuts/);
  assert.doesNotMatch(read('components/shared.jsx'), /github/i);
  assert.match(read('components/home/DashboardView.jsx'), /stripItemClass = "w-\[clamp\(112px,34vw,148px\)\]/);
});

test('wide screens get an icon-only nav and an avatar menu without repeated links', () => {
  const shared = read('components/shared.jsx');
  assert.match(shared, /aria-label=\{label\} title=\{label\}/);
  assert.doesNotMatch(shared, /\['(Diary|Compare|Monthly top)'/);
  assert.match(read('components/profile/ProfileHeaderCard.jsx'), /href="\/compare"/);
});
