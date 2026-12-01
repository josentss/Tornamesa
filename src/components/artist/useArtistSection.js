'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyShelf, mergeReleasePage, needsRemoteSync, nextReleaseRequest, retryPlan } from '@/lib/artistDiscography.mjs';

// Saved pages are cheap database reads; the full listing drains a few at once.
const MAX_LOCAL_DRAIN = 5;
// Kept only in this tab's memory, so "back" returns to the same releases and
// scroll position without reloading them.
const MEMORY_MS = 5 * 60 * 1000;
const MEMORY_ENTRIES = 20;
const memory = new Map();

function recall(key) {
  const entry = memory.get(key);
  return entry && Date.now() - entry.at < MEMORY_MS ? entry : null;
}

function remember(key, value) {
  memory.delete(key);
  memory.set(key, { ...value, at: Date.now() });
  if (memory.size > MEMORY_ENTRIES) memory.delete(memory.keys().next().value);
}

async function fetchPage(id, offset, source, group, signal) {
  const response = await fetch(`/api/artists/${encodeURIComponent(id)}?offset=${offset}&source=${source}&group=${group}`, { cache: 'no-store', signal });
  if (!response.ok) {
    const error = new Error('Artist information is unavailable');
    error.status = response.status;
    const retryAfter = Number(response.headers.get('Retry-After'));
    error.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
    throw error;
  }
  return response.json();
}

// Each filter owns its releases and cursors. A short quota wait is absorbed
// silently with a single retry; there are no retry loops.
export function useArtistSection(id, group, { enabled = true, drainLocal = false } = {}) {
  const key = `${id}:${group}:${drainLocal ? 'all' : 'preview'}`;
  const [saved] = useState(() => recall(key));
  const [shelf, setShelf] = useState(() => saved?.shelf || emptyShelf());
  const [artist, setArtist] = useState(saved?.artist || null);
  const [stale, setStale] = useState(saved ? saved.stale : true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(null); // null | 'queue' | 'block'
  const [emptyPage, setEmptyPage] = useState(false);
  const shelfRef = useRef(shelf);
  const requestRef = useRef(null);
  const timerRef = useRef(null);

  const load = useCallback(async function run(isRetry = false) {
    if (requestRef.current) return;
    let request = nextReleaseRequest(shelfRef.current);
    if (!request) return;
    const initial = !shelfRef.current.loaded;
    const controller = new AbortController();
    requestRef.current = controller;
    clearTimeout(timerRef.current);
    setWait(null);
    setBusy(true);
    setError(null);
    setEmptyPage(false);
    const pause = seconds => {
      const plan = retryPlan(seconds, isRetry);
      setWait(plan.kind);
      timerRef.current = setTimeout(() => {
        setWait(null);
        if (plan.kind === 'queue') run(true);
      }, plan.seconds * 1000);
    };
    try {
      let sync = false;
      let drained = 0;
      while (request) {
        const result = await fetchPage(id, request.offset, request.source, group, controller.signal);
        if (controller.signal.aborted) return;
        const before = shelfRef.current.albums.length;
        const updated = mergeReleasePage(shelfRef.current, result);
        shelfRef.current = updated;
        setShelf(updated);
        // A fallback with stale metadata must not replace a fresh header.
        if (!result.metadataStale) { setArtist(result.artist); setStale(false); }
        else setArtist(old => old || result.artist);
        if (result.limited) pause(result.retryAfter);
        else if (!initial) setEmptyPage(updated.albums.length === before && request.source === 'spotify');
        if (request.source === 'local' && result.offset === 0) sync = needsRemoteSync(result);
        if (initial && drainLocal && request.source === 'local' && updated.localNext != null && ++drained < MAX_LOCAL_DRAIN) {
          request = nextReleaseRequest(updated);
        } else if (initial && sync && request.source === 'local') {
          request = nextReleaseRequest(updated);
        } else request = null;
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        if (err.status === 429) pause(err.retryAfter);
        else setError(err);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, [id, group, drainLocal]);

  // A limited answer is not remembered, so the next visit asks again.
  useEffect(() => {
    if (shelf.loaded && artist && !busy && !wait && !error) remember(key, { shelf, artist, stale });
  }, [key, shelf, artist, stale, busy, wait, error]);

  useEffect(() => {
    if (!enabled) return;
    if (!shelfRef.current.loaded) load();
    return () => {
      clearTimeout(timerRef.current);
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [enabled, load]);

  return { shelf, artist, stale, error, wait, emptyPage,
    busy: busy || wait === 'queue',
    next: nextReleaseRequest(shelf),
    more: () => { if (!wait) load(); } };
}

export function sectionAlbums(shelf) {
  const unverified = !shelf.albums.length && shelf.unverified.length > 0;
  return { unverified, albums: unverified ? shelf.unverified : shelf.albums };
}
