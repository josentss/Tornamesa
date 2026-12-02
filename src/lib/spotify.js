import { reserveSpotifyRequest, recordSpotify429, logicalSpotifyEndpoint, logSpotifyCall } from '@/lib/spotifyQuota';
let cachedToken = null;
let tokenExpiry = 0;
let tokenPromise = null;

async function fetchNewToken() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET');
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString(
    'base64'
  );

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  if (!response.ok) {
    const text = await response.text();
    console.error('Spotify token error:', response.status, text);
    throw new Error(
      `Spotify token request failed (${response.status}): ${text}`
    );
  }

  const data = await response.json();
  if (!data.access_token) {
    throw new Error('Spotify did not return an access_token');
  }

  return {
    token: data.access_token,
    expiry: Date.now() + (data.expires_in - 180) * 1000,
  };
}

export async function getSpotifyToken(forceNew = false) {
  if (tokenPromise) return tokenPromise;

  if (!forceNew && cachedToken && Date.now() < tokenExpiry) {
    return cachedToken;
  }

  tokenPromise = (async () => {
    try {
      const { token, expiry } = await fetchNewToken();
      cachedToken = token;
      tokenExpiry = expiry;
      return token;
    } finally {
      tokenPromise = null;
    }
  })();

  return tokenPromise;
}

export function clearSpotifyToken() {
  cachedToken = null;
  tokenExpiry = 0;
}

// A person who just asked for something (search, tracklist) should wait a few
// seconds rather than see an error: when our own budget is momentarily full and
// frees up soon, wait once and try again. Never for cooldowns or background work.
const USER_WAIT_SECONDS = 8;
async function reserveWithGrace(priority, endpoint) {
  let gate = await reserveSpotifyRequest(priority);
  if (!gate.allowed && priority === 'high' && gate.reason === 'LOCAL_BUDGET' && gate.retryAfter <= USER_WAIT_SECONDS) {
    logSpotifyCall({ endpoint, priority, source: 'gate', reason: 'WAITED', retryAfter: gate.retryAfter });
    await new Promise(resolve => setTimeout(resolve, gate.retryAfter * 1000 + 100));
    gate = await reserveSpotifyRequest(priority);
  }
  return gate;
}

function gateDenied(gate, endpoint, priority) {
  logSpotifyCall({ endpoint, priority, source: 'gate', reason: gate.reason, status: 429, retryAfter: gate.retryAfter });
  return new Response(JSON.stringify({
    error: { status: 429, reason: gate.reason, message: 'Spotify temporarily unavailable' },
  }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(gate.retryAfter), 'X-Tornamesa-Gate': '1' },
  });
}

/**
 * One outbound Spotify call per logical operation. Never automatically
 * retry a 429: the shared gate observes Retry-After / QUOTA_EXCEEDED.
 * The single 401 token refresh is a second outbound call, so it reserves
 * budget again instead of bypassing the gate.
 */
export async function spotifyFetch(url, options = {}) {
  // priority: 'high' (default; user-requested search and tracklists),
  // 'medium' (first artist page, missing photo) or 'low' (continued discovery).
  const { priority = 'high', ...fetchOptions } = options;
  const endpoint = logicalSpotifyEndpoint(url);
  const gate = await reserveWithGrace(priority, endpoint);
  if (!gate.allowed) return gateDenied(gate, endpoint, priority);

  const started = Date.now();
  let token = await getSpotifyToken();
  const doFetch = (accessToken) =>
    fetch(url, {
      ...fetchOptions,
      cache: 'no-store',
      headers: { ...(fetchOptions.headers || {}), Authorization: `Bearer ${accessToken}` },
    });

  let response = await doFetch(token);
  if (response.status === 401) {
    clearSpotifyToken();
    const retryGate = await reserveWithGrace(priority, endpoint);
    if (!retryGate.allowed) return gateDenied(retryGate, endpoint, priority);
    token = await getSpotifyToken(true);
    response = await doFetch(token);
  }

  if (response.status === 429) {
    const info = await recordSpotify429(response);
    logSpotifyCall({ endpoint, priority, source: 'spotify', reason: info.reason, status: 429, retryAfter: info.retryAfter, durationMs: Date.now() - started });
  } else {
    logSpotifyCall({ endpoint, priority, source: 'spotify', status: response.status, durationMs: Date.now() - started });
  }
  return response;
}

export async function getUserSpotifyToken(userId) {
  const { createSupabaseServer } = await import('./supabase-server');
  const supabase = createSupabaseServer();

  const { data: connection, error } = await supabase
    .from('user_connections')
    .select('refresh_token')
    .eq('user_id', userId)
    .eq('provider', 'spotify')
    .single();

  if (error || !connection?.refresh_token) return null;

  const credentials = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString('base64');

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: connection.refresh_token,
    }).toString(),
    cache: 'no-store',
  });

  if (!response.ok) return null;

  const data = await response.json();
  return data.access_token;
}
