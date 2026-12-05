// Main destinations, shared by the phone tab bar and the wide header.
export const profileHref = (username) => (username ? `/${username}` : '/settings/profile');

export function activeTab(pathname = '', username = '') {
  const path = pathname.toLowerCase().replace(/(.)\/$/, '$1');
  const own = username ? `/${username.toLowerCase()}` : null;
  if (path === '/') return 'home';
  if (path === '/search') return 'search';
  if (path === '/diary' || (own && path === `${own}/diary`)) return 'diary';
  if (path === '/discover') return 'people';
  if (own && (path === own || path.startsWith(`${own}/`))) return 'profile';
  return null;
}

// Signed-out visitors and the account entry screens have no tab bar.
export const showsTabBar = (pathname = '', signedIn = false) =>
  signedIn && !/^\/(auth|onboarding)(\/|$)/.test(pathname);
