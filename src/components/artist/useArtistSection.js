'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyShelf, mergeReleasePage, nextAutoRequest, waitSeconds, foregroundRetryDelay, autoResumeDelay, visitState, grantManualPages, pagesUsed, recordSpotifyPage, MAX_ERROR_RESUMES } from '@/lib/artistDiscography.mjs';

// Kept only in this tab's memory, so "back" returns to the same releases and
// scroll position. Loading resumes from the saved cursors.
const MEMORY_MS = 5 * 60 * 1000;
const MEMORY_ENTRIES = 20;
const REQUEST_TIMEOUT_MS = 20000;
const memory = new Map();
const visits = new Map();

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
  if (signal.aborted) { resolve(); return; }
  const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
  const timer = setTimeout(finish, ms);
  signal.addEventListener('abort', finish, { once: true });
});

async function fetchPage(id, offset, source, group, signal) {
  const request = new AbortController();
  if (signal.aborted) request.abort();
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

// Load local releases immediately, then discover a bounded amount of Spotify
// data. The existing full-list Load more control resumes the saved cursors.
export function useArtistSection(id, group, { enabled = true, mode = 'preview' } = {}) {
  const key = `${id}:${group}:${mode}`;
  const [saved] = useState(() => recall(key) || (mode === 'all' ? recall(`${id}:${group}:preview`) : null));
  const [shelf, setShelf] = useState(() => saved?.shelf || emptyShelf());
  const [artist, setArtist] = useState(saved?.artist || null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const shelfRef = useRef(shelf);
  const artistRef = useRef(artist);
  const requestRef = useRef(null);
  const deferredRef = useRef(null);

  const keepArtist = useCallback(result => {
    if (!result.artist) return;
    const current = artistRef.current;
    const next = !current || !result.metadataStale ? result.artist : current;
    artistRef.current = { ...next, imageUrl: next.imageUrl || current?.imageUrl || null };
    setArtist(artistRef.current);
  }, []);

  const load = useCallback(async function loadCycle(allowDeferred = true) {
    if (requestRef.current) return;
    if (deferredRef.current !== null) clearTimeout(deferredRef.current);
    deferredRef.current = null;
    const controller = new AbortController();
    const { signal } = controller;
    requestRef.current = controller;
    setBusy(true);
    setError(null);
    setStopped(false);
    setWaiting(false);
    // The Spotify page allowance and the resume count belong to the visit.
    const visit = visitState(visits, id);
    const pages = { local: 0, spotify: pagesUsed(visit, mode, group) };
    let waits = 0;
    let failures = 0;
    // A quota pause or a passing failure resumes by itself, a bounded number
    // of times per visit. Only an exhausted allowance reaches the person.
    const resume = (retryAfter, max) => {
      const delay = autoResumeDelay(retryAfter, visit.resumes[group], max);
      if (delay === null) return false;
      visit.resumes[group]++;
      deferredRef.current = setTimeout(() => {
        deferredRef.current = null;
        loadCycle(false);
      }, (delay + Math.random() * 2) * 1000);
      setWaiting(true);
      return true;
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
            const seconds = foregroundRetryDelay(result.retryAfter, waits++);
            if (seconds === null) {
              if (!resume(result.retryAfter)) setStopped(true);
              return;
            }
            await sleep(seconds * 1000, signal);
          } else {
            pages[request.source]++;
            if (request.source === 'spotify') recordSpotifyPage(visit, group);
          }
        } catch (err) {
          if (signal.aborted) return;
          if (err.status === 400 || err.status === 404) { setError(err); return; }
          const seconds = err.status === 429 ? foregroundRetryDelay(err.retryAfter, waits++) : failures++ < 1 ? 1 : null;
          if (seconds === null) {
            const resumed = err.status === 429 ? resume(err.retryAfter) : resume(5, MAX_ERROR_RESUMES);
            if (!resumed) { setError(err); setStopped(true); }
            return;
          }
          await sleep(seconds * 1000, signal);
        }
        request = nextAutoRequest(shelfRef.current, mode, pages);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!signal.aborted) setBusy(false);
      }
    }
  }, [id, group, mode, keepArtist]);

  // A separate, abortable profile refresh cannot delay or erase the releases.
  // Only the album section requests it; stale photos remain visible.
  useEffect(() => {
    if (!enabled || group !== 'album' || mode !== 'preview') return;
    const controller = new AbortController();
    const { signal } = controller;
    async function refresh() {
      for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
        try {
          const result = await fetchPage(id, 0, 'profile', group, signal);
          if (signal.aborted) return;
          keepArtist(result);
          const seconds = result.profilePending ? waitSeconds(result.profileRetryAfter, attempt) : null;
          if (seconds === null || attempt === 1) return;
          await sleep(seconds * 1000, signal);
        } catch { return; }
      }
    }
    refresh();
    return () => controller.abort();
  }, [enabled, group, id, mode, keepArtist]);

  useEffect(() => {
    if (shelf.loaded && artist) remember(key, { shelf, artist });
  }, [key, shelf, artist]);

  useEffect(() => {
    if (!enabled) return;
    load();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      if (deferredRef.current !== null) clearTimeout(deferredRef.current);
      deferredRef.current = null;
    };
  }, [enabled, load]);

  return { shelf, artist, error, busy, stopped, waiting, retry: () => {
    grantManualPages(visitState(visits, id), group);
    load(true);
  } };
}

export function sectionAlbums(shelf) {
  const unverified = !shelf.albums.length && shelf.unverified.length > 0;
  return { unverified, albums: unverified ? shelf.unverified : shelf.albums };
}
