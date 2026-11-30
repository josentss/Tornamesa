import { Header } from '@/components/shared';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';

export default function Loading() {
  return <div className="flex flex-col min-h-screen bg-[#0a0f16]"><Header /><ArtistSkeleton /></div>;
}
