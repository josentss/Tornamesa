'use client';

import Logo from "@/components/Logo";
import NavIcon from '@/components/NavIcon';
import { iconButton, panel, primaryButton, secondaryButton } from '@/components/ui';
import { activeTab, profileHref } from '@/lib/navigation.mjs';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';

export function Header({ user: initialUser }) {
  const { user: authUser, signOut, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || '';
  const user = initialUser || authUser;
  const [showMenu, setShowMenu] = useState(false);
  const [username, setUsername] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);

  useEffect(() => {
    if (!user?.id) {
      setUsername(null);
      setAvatarUrl(null);
      return;
    }

    if (user.username) setUsername(user.username);
    if (user.avatar_url !== undefined) {
      setAvatarUrl(user.avatar_url || null);
    } else if (user.user_metadata?.username && !user.username) {
      setUsername(user.user_metadata.username);
    }

    let cancelled = false;
    api
      .getUserProfile(user.id)
      .then((data) => {
        if (cancelled || !data) return;
        if (data.username) setUsername(data.username);
        setAvatarUrl(data.avatar_url || null);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Error loading header profile:', err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.username, user?.avatar_url]);

  useEffect(() => {
    if (!showMenu) return;
    const close = (event) => event.key === 'Escape' && setShowMenu(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [showMenu]);

  const handleSignOut = async () => {
    try {
      await signOut();
      setShowMenu(false);
      router.push('/');
      router.refresh();
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const displayInitial = username
    ? username.charAt(0).toUpperCase()
    : user?.email?.charAt(0).toUpperCase() || '?';

  const current = activeTab(pathname, username || '');
  const links = [
    ['home', 'Home', '/'],
    ['diary', 'Diary', '/diary'],
    ['people', 'People', '/discover'],
  ];
  const menu = [
    ['Profile', profileHref(username)],
    ['Diary', '/diary'],
    ...(username ? [['Monthly top', `/${username}/monthly-top`]] : []),
    ['Compare', '/compare'],
    ['Settings', '/settings/profile'],
  ];

  return (
    <header className="w-full bg-[#0a0f16] border-b border-[#2a3645] sticky top-0 z-50">
      <div className="max-w-5xl mx-auto flex items-center gap-2 md:gap-4 px-4 md:px-6 h-[68px] md:h-[76px]">
        <Link href="/" className="shrink-0 mr-auto md:mr-0 hover:opacity-80 transition-opacity">
          <Logo />
        </Link>

        {/* From 768px up. On phones these live in the tab bar. */}
        {user && (
          <nav aria-label="Main" className="hidden md:flex items-center gap-1 lg:ml-3">
            {links.map(([id, label, href]) => (
              <Link key={id} href={href} aria-current={current === id ? 'page' : undefined}
                className={`inline-flex h-11 items-center gap-2 rounded-[13px] px-3 lg:px-4 text-sm font-semibold transition-colors ${
                  current === id ? 'bg-[#1f2b3a] text-[#7cc7e8]' : 'text-stone-400 hover:text-[#f0f9ff]'
                }`}>
                <NavIcon name={id} className="hidden lg:block w-5 h-5" />
                {label}
              </Link>
            ))}
          </nav>
        )}

        {/* Looks like a field and opens Search, which focuses its own. */}
        <Link href="/search"
          className="hidden md:flex ml-auto h-11 min-w-0 flex-1 max-w-[300px] items-center gap-2.5 rounded-[15px] bg-[#131e2c] px-4 text-sm text-stone-400 hover:text-[#f0f9ff] transition-colors">
          <NavIcon name="search" className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate">Album or artist...</span>
        </Link>

        {!user && !loading && (
          <>
            <Link href="/search" className={`${iconButton} md:hidden`} aria-label="Search">
              <NavIcon name="search" className="w-5 h-5" />
            </Link>
            <Link href="/auth/login" className={primaryButton}>Log in</Link>
          </>
        )}

        {user && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMenu(!showMenu)}
              aria-label="Account menu"
              aria-expanded={showMenu}
              className="w-11 h-11 rounded-full bg-[#1f2b3a] flex items-center justify-center overflow-hidden ring-1 ring-transparent hover:ring-[#7cc7e8] transition"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-base font-bold text-[#7cc7e8]">{displayInitial}</span>
              )}
            </button>

            {showMenu && (
              <>
                <div className="fixed inset-0 z-40" aria-hidden onClick={() => setShowMenu(false)} />
                <div className="absolute right-0 mt-2 w-52 py-1 bg-[#131e2c] border border-[#2a3645] rounded-[20px] shadow-xl shadow-black/50 z-50 overflow-hidden">
                  {menu.map(([label, href]) => (
                    <Link key={label} href={href} className="flex min-h-[44px] items-center px-4 text-sm text-stone-300 hover:text-[#7cc7e8] hover:bg-[#1f2b3a]" onClick={() => setShowMenu(false)}>
                      {label}
                    </Link>
                  ))}
                  <div className="border-t border-[#2a3645] my-1" />
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full min-h-[44px] items-center px-4 text-sm text-red-400 hover:text-red-300 hover:bg-[#1f2b3a]"
                  >
                    Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-[#2a3645] mt-auto py-6 bg-[#0a0f16]">
      <div className="max-w-5xl mx-auto px-4 md:px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-stone-400">
        <p>© {new Date().getFullYear()} Tornamesa</p>

        <div className="flex flex-wrap items-center justify-center gap-x-2 [&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:min-w-[44px] [&>a]:items-center [&>a]:justify-center [&>a]:px-2">
          <Link
            href="/privacy"
            className="hover:text-[#7cc7e8] transition-colors"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="hover:text-[#7cc7e8] transition-colors"
          >
            Terms
          </Link>
          <a
            href="https://github.com/josentss/Tornamesa"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-stone-400 hover:text-[#7cc7e8] transition-colors"
            aria-label="Tornamesa on GitHub"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              className="w-4 h-4"
              fill="currentColor"
              aria-hidden
            >
              <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

export function LoadingSpinner({ message = 'Loading...', fullScreen = false }) {
  const body = (
    <div className="flex flex-col items-center justify-center gap-3 text-stone-400">
      <div
        className="w-8 h-8 border-2 border-[#2a3645] border-t-[#7cc7e8] rounded-full animate-spin"
        aria-hidden
      />
      <p className="text-sm">{message}</p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0f16]">
        {body}
      </div>
    );
  }

  return <div className="py-16 flex items-center justify-center">{body}</div>;
}

export function ErrorMessage({ message, onDismiss, action }) {
  return (
    <div className="mb-4 p-4 bg-red-900/20 border border-red-800/60 text-red-300 text-sm rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <span className="min-w-0">{message}</span>
      <div className="flex items-center gap-2 flex-shrink-0">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-red-300 hover:text-red-100 px-1"
            aria-label="Dismiss"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title = 'Nothing here yet',
  description,
  actionLabel,
  actionHref,
  onAction,
}) {
  return (
    <div className={`py-12 sm:py-14 px-4 text-center ${panel}`}>
      <p className="text-[#f0f9ff] text-base font-semibold">{title}</p>
      {description && (
        <p className="text-stone-400 text-sm mt-1.5 max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {(actionHref || onAction) && (
        <div className="mt-4">
          {actionHref ? (
            <Link
              href={actionHref}
              className={secondaryButton}
            >
              {actionLabel || 'Explore'}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAction}
              className={secondaryButton}
            >
              {actionLabel || 'Try again'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SuccessMessage({ message }) {
  return (
    <div className="mb-4 p-3 bg-green-900/20 border border-green-800 text-green-300 text-sm rounded-xl">
      ✓ {message}
    </div>
  );
}

export default {
  Header,
  Footer,
  LoadingSpinner,
  ErrorMessage,
  EmptyState,
  SuccessMessage,
};
