"use client";

import { useMemo } from "react";
import YearlyWrappedGallery from "@/components/yearly/YearlyWrappedGallery";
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
    async load() {
      return { data: match, images: await loadMatchImages(match) };
    },
  }), [match]);

  return <YearlyWrappedGallery username={match.them} year={match.year} deck={deck} onClose={onClose} />;
}
