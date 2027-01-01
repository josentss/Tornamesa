"use client";

import { useMemo } from "react";
import MatchGame from "@/components/yearly/MatchGame";
import YearlyWrappedGallery from "@/components/yearly/YearlyWrappedGallery";
import { drawMatchCard, loadMatchImages } from "@/lib/matchStory";
import { matchCards } from "@/lib/yearMatch";

// The comparison plays in the same window as Liner Notes, with its own cards and two games.
export default function MatchStories({ match, rounds, start, onClose }) {
  const deck = useMemo(() => {
    const games = { guess: rounds.guess.length > 0, counts: rounds.counts.length > 0 };
    return {
      cards: matchCards(match, games),
      games,
      start,
      Game: (props) => <MatchGame {...props} rounds={rounds[props.id]} />,
      draw: drawMatchCard,
      title: `${match.year} · You × @${match.them}`,
      shareTitle: "Share the match",
      fileName: `match-${match.them}`,
      async load() {
        return { data: match, images: await loadMatchImages(match) };
      },
    };
  }, [match, rounds, start]);

  return <YearlyWrappedGallery username={match.them} year={match.year} deck={deck} onClose={onClose} />;
}
