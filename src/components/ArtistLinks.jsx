import Link from 'next/link';
import { Fragment } from 'react';

export default function ArtistLinks({ album }) {
  const credits = Array.isArray(album.artistCredits) ? album.artistCredits.filter(
    artist => /^[A-Za-z0-9]{22}$/.test(artist?.id || '') && typeof artist.name === 'string' && artist.name
  ) : [];
  if (!credits.length) return album.artist || 'Unknown artist';
  return credits.map((artist, i) => (
    <Fragment key={artist.id}>
      {i > 0 && ', '}
      <Link href={`/artist/${artist.id}`} prefetch={false}
        className="hover:text-[#7cc7e8] focus-visible:text-[#7cc7e8] hover:underline focus-visible:underline transition-colors">
        {artist.name}
      </Link>
    </Fragment>
  ));
}
