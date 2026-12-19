import { Header } from '@/components/shared';
import { AlbumSkeleton } from '@/components/Skeletons';
import AlbumMobileHeader from '@/components/album/AlbumMobileHeader';

export default function Loading() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <div className="hidden md:contents"><Header /></div>
      <div className="mx-auto w-full px-4 sm:px-5 pt-3 md:hidden"><AlbumMobileHeader /></div>
      <AlbumSkeleton />
    </div>
  );
}
