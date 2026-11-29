// One place for the wording of authentication errors. Only known codes are
// translated; raw provider messages are never shown to the user.
export const OFFLINE = "Can't connect. Check your internet and try again.";
const RATE = 'Too many attempts. Wait a few minutes and try again.';

const BY_CODE = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Confirm your email before logging in.',
  user_already_exists: 'This email already has an account. Try logging in.',
  email_exists: 'This email already has an account. Try logging in.',
  weak_password: 'That password is too weak. Use a longer one.',
  same_password: "Choose a password you haven't used here.",
  email_address_invalid: 'Enter a valid email address.',
  over_request_rate_limit: RATE,
  over_email_send_rate_limit: RATE,
  session_not_found: 'Your session expired. Request a new link.',
};

export function isOffline(error) {
  return error?.name === 'AuthRetryableFetchError' ||
    /failed to fetch|networkerror|load failed/i.test(error?.message || '');
}

export function authErrorMessage(error, fallback = 'Something went wrong. Try again.') {
  if (BY_CODE[error?.code]) return BY_CODE[error.code];
  if (error?.status === 429) return RATE;
  if (isOffline(error)) return OFFLINE;
  return fallback;
}

export function captchaErrorMessage(status, codes = []) {
  if (codes.includes('timeout-or-duplicate')) {
    return 'The security check expired. Please complete it again.';
  }
  if (status >= 500) return 'The security check is unavailable. Try again in a few minutes.';
  return 'The security check failed. Please complete it again.';
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
