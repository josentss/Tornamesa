'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyShelf, mergeReleasePage, nextAutoRequest, waitSeconds } from '@/lib/artistDiscography.mjs';

// Kept only in this tab's memory, so "back" returns to the same releases and
// scroll position. Loading resumes from the saved cursors.
const MEMORY_MS = 5 * 60 * 1000;
const MEMORY_ENTRIES = 20;
const REQUEST_TIMEOUT_MS = 20000;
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

const sleep = (ms, signal) => new Promise(resolve => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
});

async function fetchPage(id, offset, source, group, signal) {
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`/api/artists/${encodeURIComponent(id)}?offset=${offset}&source=${source}&group=${group}`, { cache: 'no-store', signal: request.signal });
    if (!response.ok) {
      const error = new Error('Artist information is unavailable');
      error.status = response.status;
      error.retryAfter = Number(response.headers.get('Retry-After')) || null;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

// Loads a filter on its own: saved releases first, then Spotify, waiting out
// short quota pauses. `stopped` is the only state that asks for a click.
export function useArtistSection(id, group, { enabled = true, mode = 'preview' } = {}) {
  const key = `${id}:${group}:${mode}`;
  const [saved] = useState(() => recall(key));
  const [shelf, setShelf] = useState(() => saved?.shelf || emptyShelf());
  const [artist, setArtist] = useState(saved?.artist || null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const shelfRef = useRef(shelf);
  const artistRef = useRef(artist);
  const requestRef = useRef(null);

  const load = useCallback(async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    requestRef.current = controller;
    setBusy(true);
    setError(null);
    setStopped(false);
    const pages = { local: 0, spotify: 0 };
    let waits = 0;
    let failures = 0;
    let profile = null;

    // A later answer may bring the photo; a stale one never removes it.
    const keepArtist = result => {
      const current = artistRef.current;
      const next = !current || !result.metadataStale ? result.artist : current;
      artistRef.current = { ...next, imageUrl: next.imageUrl || current?.imageUrl || null };
      setArtist(artistRef.current);
      profile = result.profilePending ? result.profileRetryAfter : result.metadataStale ? profile : null;
    };

    try {
      let request = nextAutoRequest(shelfRef.current, mode, pages);
      while (request && !signal.aborted) {
        try {
          const result = await fetchPage(id, request.offset, request.source, group, signal);
          if (signal.aborted) return;
          shelfRef.current = mergeReleasePage(shelfRef.current, result);
          setShelf(shelfRef.current);
          keepArtist(result);
          failures = 0;
          if (result.limited) {
            const seconds = waitSeconds(result.retryAfter, waits++);
            if (seconds === null) { setStopped(true); return; }
            await sleep(seconds * 1000, signal);
          } else {
            waits = 0;
            pages[request.source]++;
          }
        } catch (err) {
          if (signal.aborted) return;
          if (err.status === 400 || err.status === 404) { setError(err); return; }
          const seconds = err.status === 429 ? waitSeconds(err.retryAfter, waits++) : failures++ < 1 ? 2 : null;
          if (seconds === null) { setError(err); setStopped(true); return; }
          await sleep(seconds * 1000, signal);
        }
        request = nextAutoRequest(shelfRef.current, mode, pages);
      }
      // The photo lookup was postponed: ask again, at most twice.
      for (let attempt = 0; group === 'album' && profile && !artistRef.current?.imageUrl && attempt < 2; attempt++) {
        const seconds = waitSeconds(profile, 0);
        if (seconds === null) break;
        await sleep(seconds * 1000, signal);
        if (signal.aborted) return;
        try { keepArtist(await fetchPage(id, 0, 'local', group, signal)); } catch { break; }
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!signal.aborted) setBusy(false);
      }
    }
  }, [id, group, mode]);

  useEffect(() => {
    if (shelf.loaded && artist) remember(key, { shelf, artist });
  }, [key, shelf, artist]);

  useEffect(() => {
    if (!enabled) return;
    load();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [enabled, load]);

  return { shelf, artist, error, busy, stopped, retry: load };
}

export function sectionAlbums(shelf) {
  const unverified = !shelf.albums.length && shelf.unverified.length > 0;
  return { unverified, albums: unverified ? shelf.unverified : shelf.albums };
}
