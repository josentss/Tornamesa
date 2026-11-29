import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const errors = await import('data:text/javascript,' +
  encodeURIComponent(read('../src/lib/authErrors.js')));

test('known failures get a precise message and unknown ones stay generic', () => {
  assert.equal(errors.authErrorMessage({ code: 'invalid_credentials' }), 'Wrong email or password.');
  assert.match(errors.authErrorMessage({ status: 429 }), /Too many attempts/);
  assert.equal(errors.authErrorMessage({ name: 'AuthRetryableFetchError' }), errors.OFFLINE);
  assert.equal(errors.authErrorMessage({ message: 'db: secret detail' }, 'Nope'), 'Nope');
  assert.match(errors.captchaErrorMessage(400, ['timeout-or-duplicate']), /expired/);
  assert.match(errors.captchaErrorMessage(500), /unavailable/);
});

test('forms lock against double submit and renew the captcha', () => {
  for (const page of ['login', 'register', 'forgot-password']) {
    const source = read(`../src/app/auth/${page}/page.js`);
    assert.match(source, /if \(busy\.current\) return/, page);
    assert.match(source, /captcha\.reset\(\)/, page);
    assert.match(source, /key=\{captcha\.widgetKey\}/, page);
  }
  assert.doesNotMatch(read('../src/app/auth/login/page.js'), /Remember me/);
});

test('new password screen reports success only after signing out', () => {
  const source = read('../src/app/auth/reset-password/page.js');
  assert.ok(source.indexOf('await signOut()') < source.indexOf('setStatus("done")'));
});

test('email template keeps the Supabase link and a hosted header', () => {
  const html = read('../docs/email/reset-password.html');
  assert.match(html, /href="\{\{ \.ConfirmationURL \}\}"/);
  assert.match(html, /https:\/\/tornamesa\.app\/brand\/email-header\.png/);
  assert.ok(existsSync(new URL('../public/brand/email-header.png', import.meta.url)));
});
