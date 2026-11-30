'use client';

import { usePathname } from 'next/navigation';
import { Header } from '@/components/shared';
import { DiarySkeleton, PageSkeleton, ProfileSkeleton } from '@/components/Skeletons';

// This segment also covers the pages under a profile, so match the one on its way.
export default function Loading() {
  const [, section] = (usePathname() || '').split('/').filter(Boolean);
  const Skeleton = !section ? ProfileSkeleton : section === 'diary' ? DiarySkeleton : PageSkeleton;

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <Header />
      <Skeleton />
    </div>
  );
}
