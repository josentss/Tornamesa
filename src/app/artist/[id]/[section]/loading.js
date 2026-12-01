import { Header } from '@/components/shared';
import ReleasesSkeleton from '@/components/artist/ReleasesSkeleton';

export default function Loading() {
  return <div className="flex flex-col min-h-screen bg-[#0a0f16]"><Header /><ReleasesSkeleton /></div>;
}
