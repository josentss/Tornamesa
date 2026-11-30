// Server-only artist catalog reads. Releases are related to artists only through
// verified Spotify IDs in album_artists, never by name.
const BASE = 'spotify_id,title,artist,cover_url';
const LINK = 'album_artists!inner(artist_id)';

export function createArtistDb(supabase) {
  return {
    async getArtist(id) {
      const { data, error } = await supabase.from('artists').select('spotify_id,name,image_url,fetched_at').eq('spotify_id', id).maybeSingle();
      if (error) throw error;
      return data;
    },
    async updateArtist(row) {
      const { spotify_id, ...fields } = row;
      const { error } = await supabase.from('artists').update(fields).eq('spotify_id', spotify_id);
      if (error) throw error;
    },
    // Classified releases, filtered and paginated in the database.
    async getLocalAlbums(id, group, offset, limit) {
      let query = supabase.from('albums')
        .select(`${BASE},album_type,total_tracks,release_date,${LINK}`)
        .eq('album_artists.artist_id', id);
      if (group === 'album') query = query.eq('album_type', 'album');
      else if (group === 'single') query = query.eq('album_type', 'single').gte('total_tracks', 2);
      else query = query.or('album_type.eq.album,and(album_type.eq.single,total_tracks.gte.2)');
      const { data, error } = await query
        .order('release_date', { ascending: false, nullsFirst: false })
        .order('spotify_id')
        .range(offset, offset + limit - 1);
      if (error) throw error;
      return data || [];
    },
    // Saved releases without a known type. Uses only pre-migration columns.
    async getUnverifiedAlbums(id, limit) {
      const run = filter => {
        const query = supabase.from('albums').select(`${BASE},${LINK}`).eq('album_artists.artist_id', id);
        return (filter ? query.is('album_type', null) : query).order('spotify_id').range(0, limit - 1);
      };
      let result = await run(true);
      // 42703: the column does not exist yet (migration pending).
      if (result.error?.code === '42703') result = await run(false);
      if (result.error) throw result.error;
      return result.data || [];
    },
  };
}
