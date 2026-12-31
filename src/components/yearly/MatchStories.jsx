"use client";

import { useMemo } from "react";
import YearlyWrappedGallery from "@/components/yearly/YearlyWrappedGallery";
import { api } from "@/lib/api";
import { drawMatchCard, loadMatchImages } from "@/lib/matchStory";
import { matchCards } from "@/lib/yearMatch";

// The comparison plays in the same window as Liner Notes, with its own cards.
export default function MatchStories({ match, onClose }) {
  const deck = useMemo(() => ({
    cards: matchCards(match),
    draw: drawMatchCard,
    title: `${match.year} · You × @${match.them}`,
    shareTitle: "Share the match",
    fileName: `match-${match.them}`,
    async load(signal) {
      // Artist photos are optional: the saved ones of the page being visited.
      const extra = await api.getYearlyWrapped(match.them, { year: match.year, signal }).catch(() => null);
      const photos = Object.fromEntries((extra?.artists || []).map((artist) => [artist.name, artist.photo]));
      return { data: { ...match, photos }, images: await loadMatchImages(match, photos) };
    },
  }), [match]);

  return <YearlyWrappedGallery username={match.them} year={match.year} deck={deck} onClose={onClose} />;
}
