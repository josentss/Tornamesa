import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const recovery = await import('data:text/javascript,' +
  encodeURIComponent(read('../src/lib/passwordRecovery.js')));

function memory() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
}

test('recovery permission is tied to one user and expires', () => {
  const store = memory();
  assert.equal(recovery.hasRecovery('u1', store, 0), false);
  recovery.markRecovery('u1', store, 0);
  assert.equal(recovery.hasRecovery('u1', store, 1000), true);
  assert.equal(recovery.hasRecovery('u2', store, 1000), false);
  assert.equal(recovery.hasRecovery(undefined, store, 1000), false);
  assert.equal(recovery.hasRecovery('u1', store, 16 * 60_000), false);
  recovery.clearRecovery(store);
  assert.equal(recovery.hasRecovery('u1', store, 1000), false);
});

test('login links to the flow and the email returns to an existing page', () => {
  assert.match(read('../src/app/auth/login/page.js'), /href="\/auth\/forgot-password"/);
  assert.match(read('../src/context/AuthContext.js'), /\/auth\/reset-password`/);
  assert.ok(existsSync(new URL('../src/app/auth/forgot-password/page.js', import.meta.url)));
  const reset = read('../src/app/auth/reset-password/page.js');
  assert.match(reset, /hasRecovery\(/);
  assert.match(reset, /clearRecovery\(\)/);
});
