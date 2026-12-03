// R3. Supabase keeps a durable copy of the verified discography coverage, so a
// flushed Redis does not make an artist be discovered again from Spotify.
// Everything here tolerates the SQL not being applied yet: Redis alone works.
import { COVERAGE_COMPLETE, COVERAGE_COMPLETE_SECONDS, COVERAGE_PARTIAL_SECONDS, MAX_OFFSET, PAGE_SIZE } from './artistPage.mjs';

// Postgres/PostgREST codes for a missing table or function.
const NOT_MIGRATED = new Set(['42P01', '42883', 'PGRST202', 'PGRST205']);
const TABLE = 'artist_discography_coverage';
const validOffset = value => Number.isInteger(value) && value >= 0 && value <= MAX_OFFSET && value % PAGE_SIZE === 0;

// Switch-off without a patch: TORNAMESA_DISCOGRAPHY_BACKUP=off in Vercel.
export function coverageBackupEnabled(env = process.env) {
  return !['off', '0', 'false', 'no'].includes(String(env.TORNAMESA_DISCOGRAPHY_BACKUP || '').trim().toLowerCase());
}

function report(error) {
  if (!NOT_MIGRATED.has(error?.code)) console.warn('artist coverage backup:', error?.code || 'failed');
}

// undefined: the store could not be asked. null: nothing current is saved.
export async function readStoredCoverage(supabase, group, market, id, now = Date.now()) {
  try {
    const { data, error } = await supabase.from(TABLE).select('next_offset,complete,updated_at')
      .eq('artist_id', id).eq('release_group', group).eq('market', market).maybeSingle();
    if (error) { report(error); return undefined; }
    if (!data) return null;
    const lifetime = (data.complete ? COVERAGE_COMPLETE_SECONDS : COVERAGE_PARTIAL_SECONDS) * 1000;
    if (!(now - Date.parse(data.updated_at) < lifetime)) return null;
    return data.complete ? COVERAGE_COMPLETE : data.next_offset || null;
  } catch (error) { report(error); return undefined; }
}

async function advanceStoredCoverage(supabase, group, market, id, from, next) {
  try {
    const { error } = await supabase.rpc('advance_artist_coverage',
      { p_artist_id: id, p_group: group, p_market: market, p_from: from, p_next: next });
    if (error) { report(error); return false; }
    return true;
  } catch (error) { report(error); return false; }
}

// Wraps the artist remote: same interface, coverage kept in Redis and Supabase.
export function withDurableCoverage(remote, supabase, env = process.env) {
  if (!coverageBackupEnabled(env)) return remote;
  const { readCoverage, advanceCoverage } = remote;
  remote.readCoverage = async (group, market, id) => {
    const [cached, stored] = await Promise.all([
      readCoverage(group, market, id), readStoredCoverage(supabase, group, market, id),
    ]);
    // Coverage verified before R3 exists only in Redis: copy it once. Redis is
    // never refilled from here, so lifetimes cannot keep renewing each other.
    if (stored !== undefined && cached !== null && cached > (stored ?? 0)) {
      const next = cached >= COVERAGE_COMPLETE ? null : cached;
      if (next === null || validOffset(next)) await advanceStoredCoverage(supabase, group, market, id, 0, next);
    }
    const best = Math.max(cached ?? -1, stored ?? -1);
    return best < 0 ? null : best;
  };
  remote.advanceCoverage = async (group, market, id, from, to) => {
    if (!validOffset(from) || !(to === null || validOffset(to))) return false;
    const [cached, stored] = await Promise.all([
      advanceCoverage(group, market, id, from, to), advanceStoredCoverage(supabase, group, market, id, from, to),
    ]);
    return cached || stored;
  };
  return remote;
}
