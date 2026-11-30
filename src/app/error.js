'use client';

import { useEffect } from 'react';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';

// Kept free of the header and its data requests, so it still renders when they fail.
export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <StatusScreen
        title="Something went wrong"
        description="This page didn't load. Try again, or go back home."
      >
        <button type="button" onClick={reset} className={primaryAction}>Try again</button>
        {/* A full page load clears whatever state caused the failure. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={secondaryAction}>Go home</a>
      </StatusScreen>
    </div>
  );
}
