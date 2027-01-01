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
  assert.match(tabs, /hidden md:block w-full lg:w-\[320px\]/);
});

test('shapes stay serious: no large radii outside the wrapped cards', async () => {
  // Read with Node instead of grep, which Windows does not have.
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const root = new URL('../src/', import.meta.url);
  const large = /rounded-(\[(20|15|14|13|12)px\]|2xl|3xl)/;
  const files = readdirSync(root, { recursive: true })
    .map((name) => String(name).replaceAll('\\', '/'))
    .filter((name) => statSync(new URL(name, root)).isFile() && large.test(readFileSync(new URL(name, root), 'utf8')))
    .filter((name) => !/YearlyWrappedCards|(^|\/)api\//.test(name));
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
  assert.doesNotMatch(read('components/profile/ProfileTabsPanel.jsx'), /lg:w-\[320px\][\s\S]*Favorite Albums/);
});

test('Spin suggests one album at a time, respects reduced motion and hides when empty', () => {
  const spin = read('components/home/SpinCard.jsx');
  assert.match(spin, /motion-reduce/);
  assert.match(spin, /pool\.length === 0\) return null/);
  assert.match(read('components/home/DashboardView.jsx'), /<SpinCard/);
});

test('the header is identity and actions only: centered on phones, left-aligned on wide screens', () => {
  const header = read('components/profile/ProfileHeaderCard.jsx');
  assert.match(header, /text-center/);
  assert.match(header, /lg:text-left/);
  assert.match(header, /Edit Profile/);
  assert.match(header, /aria-label="Settings"/);
  // The figures live in the hero grid of the tabs panel, not in the header.
  assert.doesNotMatch(header, /ProfileFigures/);
  assert.doesNotMatch(header, /bg-\[#131e2c\]/);
  assert.doesNotMatch(header, /\$\{panel\}/);
  assert.match(read('components/profile/ProfileFigures.jsx'), /divide-x divide-\[#2a3645\]/);
});

test('the page goes hero (header, figures, favorites), then the tabs and the summary column', () => {
  const tabs = read('components/profile/ProfileTabsPanel.jsx');
  const at = ['cloneElement(header', '<ProfileFigures', 'Favorite Albums', 'lg:flex-row', '<Segmented', '<MonthlyTopWidget'].map((m) => tabs.indexOf(m));
  assert.ok(at.every((i) => i >= 0), 'every block is present');
  assert.deepEqual([...at].sort((x, y) => x - y), at, 'blocks are in order');
  // Wide screens: identity and figures left, favorites right. Phones stack them in the same order.
  assert.match(tabs, /lg:grid-cols-\[minmax\(0,1fr\)_560px\]/);
  assert.match(tabs, /lg:col-start-2 lg:row-span-2 lg:row-start-1/);
  assert.match(tabs, /max-w-\[520px\]/);
  assert.match(tabs, /max-w-\[568px\]/);
  // Without favorites the hero stays centered on wide screens too.
  assert.match(tabs, /const split = favorites\.length > 0/);
  assert.match(tabs, /cloneElement\(header, \{ split \}\)/);
  assert.doesNotMatch(tabs, /md:w-\[148px\]/);
  assert.match(tabs, /className="mb-4 w-full"/);
  // Compare appears once, at the end of Activity, and the tops sit under the figures on phones.
  assert.equal((tabs.match(/show=\{\["compare"\]\}/g) || []).length, 1);
  assert.match(tabs, /className="mt-1 justify-center md:hidden"/);
  assert.match(read('app/[username]/UserProfileClient.jsx'), /header=\{headerCard\}/);
  assert.match(read('app/[username]/UserProfileClient.jsx'), /profileStats=\{profileStats\}/);
});

test('the profile skeleton follows the same order as the page', () => {
  const sk = read('components/Skeletons.jsx');
  const profile = sk.slice(sk.indexOf('export function ProfileSkeleton'), sk.indexOf('export function AlbumSkeleton'));
  assert.match(profile, /max-w-\[520px\]/);
  assert.match(profile, /max-w-\[568px\]/);
  assert.match(profile, /w-\[320px\]/);
  assert.match(profile, /lg:grid-cols-\[minmax\(0,1fr\)_560px\]/);
});
