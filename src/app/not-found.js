import Link from 'next/link';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <Header />
      <StatusScreen
        title="Page not found"
        description="There's nothing at this address. Check the link, or look for the album you had in mind."
      >
        <Link href="/search" className={primaryAction}>Search albums</Link>
        <Link href="/" className={secondaryAction}>Go home</Link>
      </StatusScreen>
      <Footer />
    </div>
  );
}
