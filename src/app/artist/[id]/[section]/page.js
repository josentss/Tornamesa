import { notFound } from 'next/navigation';
import ArtistReleasesClient from '@/components/artist/ArtistReleasesClient';
import { SECTIONS } from '@/lib/artistDiscography.mjs';

export default function ArtistReleasesPage({ params }) {
  const section = SECTIONS.find(item => item.slug === params.section);
  if (!section) notFound();
  return <ArtistReleasesClient key={`${params.id}:${section.slug}`} id={params.id} group={section.group} />;
}
