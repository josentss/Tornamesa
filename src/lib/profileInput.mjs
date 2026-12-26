// Validation of the profile fields that end up in links, images or JSON columns.
const AVATAR_PREFIX = 'https://res.cloudinary.com/ctgcewhd/image/upload/';
const COVER_HOSTS = new Set(['i.scdn.co', 'mosaic.scdn.co', 'wrapped-images.spotifycdn.com']);
const ALBUM_ID = /^[A-Za-z0-9]{22}$/;

const ok = (value) => ({ ok: true, value });
const fail = (error) => ({ ok: false, value: null, error });

function toUrl(text) {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** Accepts http(s) links only. A bare domain is completed with https://. */
export function parseWebsite(input) {
  const text = typeof input === 'string' ? input.trim() : '';
  if (!text) return ok(null);
  const error = 'Website must be a valid http or https address.';
  // "host:port" is not a scheme, "javascript:..." is.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text);
  const url = toUrl(hasScheme ? text : `https://${text}`);
  if (!url || text.length > 200 || /\s/.test(text)) return fail(error);
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return fail(error);
  if (url.username || url.password) return fail(error);
  return ok(url.href);
}

/** New avatars must come from the app's own upload preset. */
export function parseAvatarUrl(input, current = null) {
  if (input == null || input === '') return ok(null);
  if (typeof input === 'string' && input === current) return ok(current);
  const url = typeof input === 'string' && input.length <= 500 ? toUrl(input) : null;
  if (!url || !url.href.startsWith(AVATAR_PREFIX)) return fail('Upload the avatar from this app.');
  return ok(url.href);
}

function coverUrl(value) {
  const url = typeof value === 'string' && value.length <= 500 ? toUrl(value) : null;
  return url?.protocol === 'https:' && COVER_HOSTS.has(url.hostname) ? url.href : null;
}

const text = (value) => (typeof value === 'string' ? value.slice(0, 500) : '');

/** At most three albums, keeping only the fields the profile renders. */
export function parseFavoriteAlbums(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((album) => album && ALBUM_ID.test(String(album.id)))
    .slice(0, 3)
    .map((album) => ({
      id: album.id,
      title: text(album.title),
      artist: text(album.artist),
      coverUrl: coverUrl(album.coverUrl),
    }));
}
