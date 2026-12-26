import { notFound } from 'next/navigation';
import ArtistReleasesClient from '@/components/artist/ArtistReleasesClient';
import { SECTIONS } from '@/lib/artistDiscography.mjs';

export default async function ArtistReleasesPage({ params }) {
  const { id, section: slug } = await params;
  const section = SECTIONS.find(item => item.slug === slug);
  if (!section) notFound();
  return <ArtistReleasesClient key={`${id}:${section.slug}`} id={id} group={section.group} />;
}
