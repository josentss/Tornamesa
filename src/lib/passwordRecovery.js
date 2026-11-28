// Remembers that the current session came from a password recovery email, so
// /auth/reset-password never lets an ordinary session skip the current password.
const KEY = 'tornamesa:password-recovery';
const TTL = 15 * 60_000;

export function markRecovery(userId, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    storage.setItem(KEY, JSON.stringify({ userId, until: now + TTL }));
  } catch {
    /* storage blocked: the page will ask for a new link */
  }
}

export function hasRecovery(userId, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return !!userId && saved?.userId === userId && saved.until > now;
  } catch {
    return false;
  }
}

export function clearRecovery(storage = globalThis.sessionStorage) {
  try {
    storage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}
