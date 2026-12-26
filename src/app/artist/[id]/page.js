import ArtistPageClient from '@/components/artist/ArtistPageClient';

export default async function ArtistPage({ params }) {
  const { id } = await params;
  return <ArtistPageClient key={id} id={id} />;
}
