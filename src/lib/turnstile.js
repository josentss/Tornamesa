import { captchaErrorMessage, OFFLINE } from '@/lib/authErrors';

export async function verifyTurnstileToken(token) {
  let res;
  try {
    res = await fetch('/api/auth/verify-turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(captchaErrorMessage(res.status, data.codes));
  }
  return true;
}
