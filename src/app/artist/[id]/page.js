import ArtistPageClient from '@/components/artist/ArtistPageClient';

export default function ArtistPage({ params }) {
  return <ArtistPageClient key={params.id} id={params.id} />;
}
