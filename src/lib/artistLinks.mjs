// Catalog-only enrichment. The legacy artist string and all other fields are preserved.
const ID = /^[A-Za-z0-9]{22}$/;
export async function attachAlbumArtistCredits(supabase, albums) {
  const ids = [...new Set(albums.map(a => a?.id).filter(id => typeof id === 'string' && ID.test(id)))];
  const byAlbum = new Map();
  try {
    // Up to 100 credits per album by A1's DB constraint. Small chunks and
    // deterministic pagination avoid PostgREST's default row cap and N+1 reads.
    for (let start = 0; start < ids.length; start += 50) {
      const chunk = ids.slice(start, start + 50);
      for (let offset = 0; offset < chunk.length * 100; offset += 500) {
        const { data, error } = await supabase.from('album_artists')
          .select('album_id,position,artist:artists(spotify_id,name)')
          .in('album_id', chunk).order('album_id').order('position')
          .range(offset, offset + 499);
        if (error) throw error;
        for (const row of data || []) {
          if (!chunk.includes(row.album_id) || !ID.test(row.artist?.spotify_id || '') || !row.artist?.name) continue;
          const credits = byAlbum.get(row.album_id) || [];
          credits.push({ id: row.artist.spotify_id, name: row.artist.name, position: row.position });
          byAlbum.set(row.album_id, credits);
        }
        if (!data || data.length < 500) break;
      }
    }
  } catch (error) {
    // Do not expose partial credits or break existing search/album/list workflows.
    console.warn('artist links unavailable:', error?.code || 'read failed');
    byAlbum.clear();
  }
  return albums.map(album => ({ ...album,
    artistCredits: (byAlbum.get(album.id) || []).sort((a, b) => a.position - b.position)
      .map(({ id, name }) => ({ id, name })),
  }));
}
