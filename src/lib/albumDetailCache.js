import { Redis } from '@upstash/redis';

const TTL_SECONDS = 60 * 60; // temporary Spotify metadata only, never permanent
// A partial tracklist is kept briefly so it can be completed once quota allows.
const PARTIAL_TTL_SECONDS = 5 * 60;
const ttlFor = details => (details?.metadataStatus === 'complete' ? TTL_SECONDS : PARTIAL_TTL_SECONDS);
const LIMIT = 100;
const KEY_PREFIX = 'tornamesa:spotify:album-details:v1:';
const memory = new Map();
let redis = null;

function redisClient() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  if (!redis) redis = Redis.fromEnv();
  return redis;
}

export async function readCachedAlbumDetails(id) {
  if (!/^[a-zA-Z0-9]{22}$/.test(String(id || ''))) return null;
  const entry = memory.get(id);
  if (entry?.until > Date.now()) return entry.data;
  if (entry) memory.delete(id);

  const client = redisClient();
  if (!client) return null;
  try {
    const value = await client.get(KEY_PREFIX + id);
    if (value && typeof value === 'object' && Array.isArray(value.tracks)) {
      memory.set(id, { data: value, until: Date.now() + (value.metadataStatus === 'complete' ? 60_000 : 30_000) });
      return value;
    }
  } catch (e) {
    console.warn('Album detail cache read:', e.message);
  }
  return null;
}

export async function storeCachedAlbumDetails(id, details) {
  if (!/^[a-zA-Z0-9]{22}$/.test(String(id || '')) || !details) return;
  const ttl = ttlFor(details);
  memory.set(id, { data: details, until: Date.now() + ttl * 1000 });
  if (memory.size > LIMIT) memory.delete(memory.keys().next().value);

  const client = redisClient();
  if (client) {
    try {
      await client.set(KEY_PREFIX + id, details, { ex: ttl });
    } catch (e) {
      console.warn('Album detail cache write:', e.message);
    }
  }
}
