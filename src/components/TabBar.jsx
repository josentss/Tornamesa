'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import NavIcon from '@/components/NavIcon';
import { activeTab, profileHref, showsTabBar } from '@/lib/navigation.mjs';

// Phone navigation. From 768px up the header carries these destinations.
export default function TabBar() {
  const { user } = useAuth();
  const pathname = usePathname() || '';
  if (!showsTabBar(pathname, Boolean(user))) return null;

  const username = user.username || user.user_metadata?.username || '';
  const current = activeTab(pathname, username);
  const tabs = [
    ['home', 'Home', '/'],
    ['search', 'Search', '/search'],
    ['diary', 'Diary', '/diary'],
    ['people', 'People', '/discover'],
    ['profile', 'Profile', profileHref(username)],
  ];

  return (
    <>
      {/* Keeps the end of every page reachable above the fixed bar. */}
      <div aria-hidden="true" className="md:hidden shrink-0 h-[calc(4.5rem+env(safe-area-inset-bottom,0px))]" />
      <nav aria-label="Main"
        className="md:hidden fixed inset-x-4 mx-auto max-w-[380px] bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 rounded-full border border-[#95c9eb]/25 bg-[#142638]/95 supports-[backdrop-filter:blur(1px)]:bg-[#142638]/80 backdrop-blur-xl shadow-lg shadow-black/30">
        <ul className="flex h-12 px-1.5 py-0.5">
          {tabs.map(([id, label, href]) => (
            <li key={id} className="flex-1 min-w-0">
              <Link href={href} aria-label={label} title={label} aria-current={current === id ? 'page' : undefined}
                className={`flex h-full rounded-full items-center justify-center focus-visible:outline focus-visible:outline-offset-[-3px] focus-visible:outline-[#7cc7e8] transition-colors ${
                  current === id ? 'bg-[#7cc7e8]/15 text-[#9cdeff]' : 'text-[#c1cdda]'
                }`}>
                <NavIcon name={id} className="w-[22px] h-[22px]" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
