import { Header } from '@/components/shared';
import { AlbumSkeleton } from '@/components/Skeletons';

export default function Loading() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <Header />
      <AlbumSkeleton />
    </div>
  );
}
