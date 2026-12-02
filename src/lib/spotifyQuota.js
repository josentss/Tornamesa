/**
 * Conservative, configurable app-wide Spotify request gate.
 *
 * With Upstash configured, the budget and cooldown are shared between all
 * Vercel instances. Without Upstash, they degrade to best-effort per instance;
 * remote import search is separately disabled without Upstash.
 *
 * This does not claim to know Spotify's actual account quota.
 */
import { Redis } from '@upstash/redis';
import { rateLimit } from '@/lib/rateLimit';

const COOLDOWN_KEY = 'tornamesa:spotify:cooldown-v1';
let instanceCooldownUntil = 0;
let redis;

export function spotifySharedQuotaConfigured() {
  return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function getRedis() {
  if (!spotifySharedQuotaConfigured()) return null;
  if (!redis) redis = Redis.fromEnv();
  return redis;
}

/**
 * Parse a Retry-After header (delta-seconds or HTTP-date).
 * Missing/blank/invalid values return null so callers apply their fallback
 * (Number(null) === 0 must never shorten the pause).
 */
export function retryAfterSeconds(value, now = Date.now()) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) return Math.ceil(Number(text));
  if (!/[A-Za-z]/.test(text)) return null; // negative/garbled numbers are not dates
  const date = Date.parse(text);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - now) / 1000)) : null;
}

export function isQuotaExceeded(body) {
  return body?.error?.reason === 'QUOTA_EXCEEDED' || body?.reason === 'QUOTA_EXCEEDED';
}

function clamp(seconds) {
  return Math.max(1, Math.min(86400, Math.ceil(Number(seconds) || 1)));
}

export async function readSpotifyCooldown() {
  const now = Date.now();
  if (instanceCooldownUntil > now) {
    return Math.ceil((instanceCooldownUntil - now) / 1000);
  }
  const client = getRedis();
  if (client) {
    try {
      const until = Number(await client.get(COOLDOWN_KEY)) || 0;
      if (until > now) {
        instanceCooldownUntil = until;
        return Math.ceil((until - now) / 1000);
      }
    } catch (e) {
      console.warn('Spotify cooldown Redis read:', e.message);
    }
  }
  return 0;
}

// Atomic "extend, never shorten": keeps the later of the stored and new deadline.
const EXTEND_COOLDOWN_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0') or 0
local want = tonumber(ARGV[1])
local now = tonumber(ARGV[2])
local target = want
if cur > want then target = cur end
local ttl = target - now
if ttl < 1000 then ttl = 1000 end
redis.call('SET', KEYS[1], tostring(target), 'PX', ttl)
return target
`;

export async function holdSpotifyRequests(seconds) {
  const ttl = clamp(seconds);
  const now = Date.now();
  const until = now + ttl * 1000;
  instanceCooldownUntil = Math.max(instanceCooldownUntil, until);
  const client = getRedis();
  if (client) {
    try {
      const target = Number(await client.eval(EXTEND_COOLDOWN_LUA, [COOLDOWN_KEY], [String(until), String(now)]));
      if (Number.isFinite(target)) instanceCooldownUntil = Math.max(instanceCooldownUntil, target);
    } catch (e) {
      console.warn('Spotify cooldown Redis write:', e.message);
    }
  }
}

const WINDOW_MS = 30000;
const BUDGET_KEY = 'tornamesa:spotify:budget-v2';
// Default 6 calls per rolling 30 s (SPOTIFY_CALLS_PER_30S, 1-12). Production logs
// showed every rejection came from this own cap (never from Spotify) with 4, so
// interactive use was being throttled for no protective gain. Spotify publishes
// no number, so it stays well below the ~180 requests/min seen in community tests.
// Capacity kept free for higher tiers: user-requested search and tracklists
// (high) can always use the whole allowance; first artist pages and missing
// photos (medium) leave one call; speculative or continued discovery (low)
// leaves two. One shared counter, so the tiers cannot add up beyond the limit.
const TIER_RESERVE = { high: 0, medium: 1, low: 2 };

export function spotifyGlobalLimit() {
  const requested = Number(process.env.SPOTIFY_CALLS_PER_30S);
  return Number.isFinite(requested) && requested > 0
    ? Math.min(12, Math.max(1, Math.floor(requested)))
    : 6;
}

export function priorityLimit(priority) {
  const reserve = TIER_RESERVE[priority] ?? TIER_RESERVE.low;
  return Math.max(1, spotifyGlobalLimit() - reserve);
}

/** Artist allowance: never more than `max`, and always leaves two calls for search/tracklists. */
export function artistCallBudget(max = 3) {
  return Math.max(1, Math.min(max, spotifyGlobalLimit() - 2));
}

// Atomic across instances: trim the window, compare with this tier's cap and
// record the call in one step. Returns {1, 0} or {0, msUntilAllowed}.
export const SPOTIFY_BUDGET_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local cap = tonumber(ARGV[3])
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count >= cap then
  local idx = count - cap
  local oldest = redis.call('ZRANGE', key, idx, idx, 'WITHSCORES')
  local retry = window
  if oldest[2] then retry = tonumber(oldest[2]) + window - now end
  if retry < 1 then retry = 1 end
  return {0, retry}
end
redis.call('ZADD', key, now, ARGV[4])
redis.call('PEXPIRE', key, window)
return {1, 0}`;

export async function reserveSpotifyRequest(priority = 'high') {
  const paused = await readSpotifyCooldown();
  if (paused) return { allowed: false, retryAfter: paused, reason: 'COOLDOWN' };

  const cap = priorityLimit(priority);
  const client = getRedis();
  if (client) {
    try {
      const now = Date.now();
      const member = now + '-' + Math.random().toString(36).slice(2, 10);
      const res = await client.eval(SPOTIFY_BUDGET_LUA, [BUDGET_KEY], [String(now), String(WINDOW_MS), String(cap), member]);
      const [ok, retryMs] = Array.isArray(res) ? res.map(Number) : [NaN, NaN];
      if (ok === 1) return { allowed: true };
      if (ok === 0) return { allowed: false, retryAfter: Math.max(1, Math.ceil(retryMs / 1000)), reason: 'LOCAL_BUDGET' };
    } catch (e) {
      console.warn('Spotify budget Redis:', e.message);
    }
  }
  // Redis unavailable: best-effort per instance, still honoring the tier cap.
  const result = await rateLimit('spotify:shared-outbound', {
    limit: cap,
    windowMs: WINDOW_MS,
    name: 'spotify-outbound-v1',
  });
  return result.ok
    ? { allowed: true }
    : { allowed: false, retryAfter: result.retryAfterSec || 30, reason: 'LOCAL_BUDGET' };
}

export async function recordSpotify429(response) {
  const body = await response.clone().json().catch(() => null);
  const quotaExceeded = isQuotaExceeded(body);
  const header = response.headers.get('Retry-After');
  const retry = retryAfterSeconds(header);
  const seconds = clamp(retry ?? (quotaExceeded ? 1800 : 90));
  await holdSpotifyRequests(seconds);
  return {
    quotaExceeded,
    reason: quotaExceeded ? 'QUOTA_EXCEEDED' : 'SPOTIFY_429',
    retryAfter: seconds,
    retryAfterHeader: retry !== null,
  };
}

/** Logical endpoint name without IDs, query strings or tokens. */
export function logicalSpotifyEndpoint(url) {
  try {
    const path = new URL(String(url)).pathname.replace(/^\/v1\//, '');
    return path
      .split('/')
      .map((part, i) => (i % 2 === 1 && /^[A-Za-z0-9]{10,}$/.test(part) ? ':id' : part))
      .join('/') || 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Structured, secret-free log line for outbound Spotify calls and denials. */
export function logSpotifyCall(fields) {
  try {
    console.info('[spotify]', JSON.stringify({
      endpoint: fields.endpoint,
      priority: fields.priority ?? null,
      source: fields.source,
      reason: fields.reason ?? null,
      status: fields.status ?? null,
      retryAfter: fields.retryAfter ?? null,
      durationMs: fields.durationMs ?? null,
    }));
  } catch { /* logging must never break a request */ }
}

/**
 * Fail closed when Upstash is unavailable: import previews always have
 * offline mode, but remote discovery must share a real cross-instance budget.
 */
export async function reserveSpotifyImportSearch(userId, fileHash) {
  const client = getRedis();
  if (!client) return { allowed: false, unavailable: true };
  const key = 'tornamesa:spotify:import-file:v1:' + userId + ':' + fileHash;
  try {
    const attempts = Number(await client.incr(key));
    if (attempts === 1) await client.expire(key, 3600);
    return { allowed: attempts <= 3, unavailable: false };
  } catch (e) {
    console.warn('Spotify import budget Redis:', e.message);
    return { allowed: false, unavailable: true };
  }
}
