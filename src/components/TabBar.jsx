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
      <div aria-hidden="true" className="md:hidden shrink-0 h-[calc(3rem+1px+env(safe-area-inset-bottom,0px))]" />
      <nav aria-label="Main"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#2a3645] bg-[#0a0f16]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]">
        <ul className="flex h-12">
          {tabs.map(([id, label, href]) => (
            <li key={id} className="flex-1 min-w-0">
              <Link href={href} aria-label={label} title={label} aria-current={current === id ? 'page' : undefined}
                className={`flex h-full items-center justify-center focus-visible:outline focus-visible:outline-offset-[-3px] focus-visible:outline-[#7cc7e8] transition-colors ${
                  current === id ? 'text-[#7cc7e8]' : 'text-stone-400'
                }`}>
                <NavIcon name={id} className="w-5 h-5" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
