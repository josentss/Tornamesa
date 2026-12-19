// Live search uses a local-only preview and a later ordinary search. The server
// remains authoritative for Spotify freshness, rate limits and curated IDs.
export const LOCAL_DELAY_MS = 500;
export const REMOTE_DELAY_MS = 1200;
export const REMOTE_SPACING_MS = 2500;
export const SEARCH_SNAPSHOT_KEY = 'tornamesa:search-view:v1';
export const SNAPSHOT_TTL_MS = 10 * 60 * 1000;
export const SEARCH_TYPES = ['all', 'album', 'single', 'compilation', 'artist'];
export const initialSearch = () => ({
  query: '', filter: 'all', results: [], artists: [], pending: false,
  complete: false, error: null,
});
const normalizeFilter = filter => SEARCH_TYPES.includes(filter) ? filter : 'all';
const keyFor = (query, filter) => JSON.stringify([query.trim(), filter]);

export function readSearchSnapshot(storage, now = Date.now()) {
  try {
    const cached = JSON.parse(storage.getItem(SEARCH_SNAPSHOT_KEY) || 'null');
    if (!cached || !Number.isFinite(cached.savedAt) || cached.savedAt > now ||
        now - cached.savedAt > SNAPSHOT_TTL_MS || typeof cached.query !== 'string' ||
        cached.query.trim().length < 2 || !SEARCH_TYPES.includes(cached.filter) ||
        !Array.isArray(cached.results) || !Array.isArray(cached.artists)) return null;
    return {
      ...initialSearch(), query: cached.query, filter: cached.filter,
      results: cached.results.slice(0, 15), artists: cached.artists.slice(0, 6),
      complete: cached.complete === true, scrollY: Math.max(0, Number(cached.scrollY) || 0),
    };
  } catch { return null; }
}

export function saveSearchSnapshot(storage, state, scrollY = 0, now = Date.now()) {
  try {
    if (state.error || state.query.trim().length < 2 || (!state.complete && !state.results.length && !state.artists.length)) {
      storage.removeItem(SEARCH_SNAPSHOT_KEY);
      return;
    }
    storage.setItem(SEARCH_SNAPSHOT_KEY, JSON.stringify({
      query: state.query, filter: state.filter, complete: state.complete, results: state.results.slice(0, 15),
      artists: state.artists.slice(0, 6), scrollY: Math.max(0, Number(scrollY) || 0), savedAt: now,
    }));
  } catch { /* Storage is optional, including private browsing. */ }
}

// The scheduler is independent of React and time is injectable for tests.
// Stale responses cannot overwrite a newer query, even if abort is ignored.
export function createLiveSearch({ searchAlbums, searchArtists, onState,
  schedule = setTimeout, unschedule = clearTimeout, now = Date.now }) {
  let state = initialSearch();
  let job = null;
  let lastFullAt = -Infinity;
  const emit = patch => { state = { ...state, ...patch }; onState(state); };
  const active = candidate => job === candidate && !candidate.abort.signal.aborted;
  const cancel = () => {
    if (!job) return;
    unschedule(job.localTimer);
    unschedule(job.remoteTimer);
    job.abort.abort();
    job = null;
  };

  async function phase(candidate, localOnly) {
    const options = { signal: candidate.abort.signal, localOnly };
    const calls = [];
    const run = async (kind, fn) => {
      try {
        const found = await fn();
        if (!active(candidate)) return;
        if (!localOnly) candidate.fullSucceeded.add(kind);
        if (!localOnly || !candidate.fullSucceeded.has(kind)) {
          emit({ [kind]: Array.isArray(found) ? found : [] });
        }
      } catch (error) {
        if (!localOnly && active(candidate)) candidate.errors.push(error?.message || 'Search failed');
      }
    };
    if (candidate.filter !== 'artist') {
      calls.push(run('results', () => searchAlbums(candidate.query, candidate.filter, options)));
    }
    if (candidate.filter === 'all' || candidate.filter === 'artist') {
      calls.push(run('artists', () => searchArtists(candidate.query, options)));
    }
    await Promise.all(calls);
  }

  function startLocal(candidate) {
    if (!active(candidate) || candidate.fullStarted) return;
    candidate.localPromise = phase(candidate, true);
  }

  async function startFull(candidate) {
    if (!active(candidate) || candidate.fullStarted) return;
    candidate.fullStarted = true;
    unschedule(candidate.localTimer);
    unschedule(candidate.remoteTimer);
    lastFullAt = now();
    await phase(candidate, false);
    // If the remote phase failed, a pending local response can still supply
    // useful results. Successful remote sections cannot be overwritten.
    await candidate.localPromise;
    if (!active(candidate)) return;
    const error = !state.results.length && !state.artists.length
      ? candidate.errors[0] || null : null;
    emit({ pending: false, complete: true, error });
  }

  function change(raw, requestedFilter = state.filter, { immediate = false, keepResults = false } = {}) {
    const query = String(raw || '');
    const trimmed = query.trim();
    const filter = normalizeFilter(requestedFilter);
    const key = keyFor(query, filter);
    if (key === keyFor(state.query, state.filter) && (job || state.complete)) {
      emit({ query });
      if (immediate && job && !job.fullStarted) startFull(job);
      // Enter retries an actual failed search, but doesn't duplicate a
      // completed or in-flight successful one.
      if (!(immediate && state.complete && state.error)) return;
    }
    cancel();
    emit({ query, filter, results: keepResults ? state.results : [], artists: keepResults ? state.artists : [], error: null,
      complete: false, pending: trimmed.length >= 2 });
    if (trimmed.length < 2) return;
    const candidate = { query: trimmed, filter, abort: new AbortController(),
      fullStarted: false, fullSucceeded: new Set(), errors: [], localPromise: null };
    job = candidate;
    if (immediate) {
      startFull(candidate);
    } else {
      candidate.localTimer = schedule(() => startLocal(candidate), LOCAL_DELAY_MS);
      const wait = Math.max(REMOTE_DELAY_MS, lastFullAt + REMOTE_SPACING_MS - now());
      candidate.remoteTimer = schedule(() => startFull(candidate), wait);
    }
  }
  return {
    change,
    restore(snapshot) {
      cancel();
      if (snapshot) {
        const { scrollY, ...rest } = snapshot;
        emit(rest);
      }
    },
    dispose: cancel,
  };
}
