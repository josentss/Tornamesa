import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = new URL('../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, src), 'utf8');

test('home sections keep the agreed order', () => {
  const text = read('components/home/DashboardView.jsx');
  const order = ['title="This month"', 'title="Friends activity"', '<OnThisDay', '<SpinCard', 'title="Your recent activity"', 'title="Reviews from friends"'];
  const at = order.map((marker) => text.indexOf(marker));
  assert.ok(at.every((i) => i >= 0), 'every section is present');
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'sections are in order');
  // This month is always a top 5; Friends activity shows six covers on wide screens.
  assert.match(text, /friendsGrouped\.slice\(0, 6\)/);
  assert.match(text, /\(monthlyTop \|\| \[\]\)\.slice\(0, 5\)/);
  // The home has no To listen row, and friends' ratings only show in Reviews from friends.
  assert.doesNotMatch(text, /To listen/);
  assert.doesNotMatch(text, /rating=\{item\.rating\}/);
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

test('tops and Compare sit in the tabs, the footer is plain and covers show about two and a half', () => {
  assert.doesNotMatch(read('components/profile/ProfileHeaderCard.jsx'), /ProfileShortcuts/);
  const tabs = read('components/profile/ProfileTabsPanel.jsx');
  assert.match(tabs, /show=\{\["monthly", "yearly"\]\}/);
  assert.match(tabs, /show=\{\["compare"\]\}/);
  assert.doesNotMatch(read('components/shared.jsx'), /github/i);
  assert.match(read('components/home/DashboardView.jsx'), /stripItemClass = "w-\[clamp\(112px,34vw,148px\)\]/);
});

test('wide screens get an icon-only nav and an avatar menu without repeated links', () => {
  const shared = read('components/shared.jsx');
  assert.match(shared, /aria-label=\{label\} title=\{label\}/);
  assert.doesNotMatch(shared, /\['(Diary|Compare|Monthly top)'/);
  assert.match(read('components/profile/ProfileShortcuts.jsx'), /"\/compare"/);
});

test('the logo is Home, search is an icon, and profile favorites are a shelf above the tabs', () => {
  const shared = read('components/shared.jsx');
  assert.doesNotMatch(shared, /\['home', 'Home'/);
  assert.doesNotMatch(shared, /Album or artist/);
  assert.doesNotMatch(read('components/profile/ProfileHeaderCard.jsx'), /favorite_albums/);
  assert.match(read('components/profile/ProfileTabsPanel.jsx'), /favorite_albums/);
  assert.doesNotMatch(read('components/profile/ProfileTabsPanel.jsx'), /lg:w-\[300px\][\s\S]*Favorite Albums/);
});

test('Spin suggests one album at a time, respects reduced motion and hides when empty', () => {
  const spin = read('components/home/SpinCard.jsx');
  assert.match(spin, /motion-reduce/);
  assert.match(spin, /pool\.length === 0\) return null/);
  assert.match(read('components/home/DashboardView.jsx'), /<SpinCard/);
});

test('phone profile has an icon column and a plain stats strip', () => {
  const header = read('components/profile/ProfileHeaderCard.jsx');
  assert.match(header, /aria-label="Edit profile"/);
  assert.match(header, /ShareIcon/);
  assert.match(header, /<ProfileFigures/);
  assert.match(read('components/profile/ProfileFigures.jsx'), /divide-x divide-\[#2a3645\]/);
  assert.doesNotMatch(header, /\$\{panel\}/);
});

test('the header is one full-width block that holds the figures, and the columns start below it', () => {
  const tabs = read('components/profile/ProfileTabsPanel.jsx');
  const header = read('components/profile/ProfileHeaderCard.jsx');
  // The figures belong to the header, not to the side column.
  assert.match(header, /<ProfileFigures/);
  assert.doesNotMatch(tabs, /<ProfileFigures/);
  // The header comes before the two columns, and favorites fill their column.
  assert.ok(tabs.includes('{header}'));
  assert.ok(tabs.indexOf('{header}') < tabs.indexOf('lg:flex-row'), 'header sits above the columns');
  assert.doesNotMatch(tabs, /md:w-\[148px\]/);
  assert.match(read('app/[username]/UserProfileClient.jsx'), /header=\{headerCard\}/);
});
