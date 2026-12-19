"use client";

import { useState, useEffect, useRef } from "react";
import { groupTracksByDisc } from "@/lib/trackDiscs.mjs";
import { isTracklistPaused, tracklistRetryDelay, tracklistRetryJitter } from "@/lib/tracklistRetry.mjs";
import { useAuth } from "@/context/AuthContext";
import { Header, Footer } from "@/components/shared";
import { AlbumSkeleton } from "@/components/Skeletons";
import StatusScreen, { primaryAction, secondaryAction } from "@/components/StatusScreen";
import { api } from "@/lib/api";
import Image from "next/image";
import Link from "next/link";
import Toast from "@/components/Toast";
import SaveToListModal from "@/components/album/SaveToListModal";
import ArtistLinks from "@/components/ArtistLinks";
import ReviewsSection from "@/components/album/ReviewsSection";
import AlbumDialog from "@/components/album/AlbumDialog";
import AlbumIcon from "@/components/album/AlbumIcon";
import AlbumOptions from "@/components/album/AlbumOptions";
import { averageAlbumRating, coverAmbientColor } from "@/lib/albumPresentation.mjs";

function StarRating({ value, onChange }) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value || 0;
  return (
    <div role="group" aria-label="Rate from 1 to 10" className="grid grid-cols-10 min-w-0" onMouseLeave={() => setHovered(0)}>
      {Array.from({ length: 10 }, (_, i) => {
        const n = i + 1;
        return (
          <button key={n} type="button" onClick={() => onChange(n)}
            onMouseEnter={() => setHovered(n)} aria-pressed={value === n}
            className="min-w-0 h-11 flex items-center justify-center rounded focus-visible:outline focus-visible:outline-[#7cc7e8]"
            aria-label={`Rate ${n} out of 10`}>
            <AlbumIcon name="star" filled={n <= display}
              className={`w-full max-w-[24px] h-6 md:max-w-[28px] md:h-7 ${n <= display ? "text-yellow-400" : "text-stone-400"}`} />
          </button>
        );
      })}
    </div>
  );
}

const secondary = "inline-flex min-h-[50px] items-center justify-center gap-2 px-3 md:px-4 rounded-xl bg-[#1f2b3a] border border-[#2a3645] text-[#f0f9ff] font-semibold text-sm sm:text-base hover:border-[#7cc7e8]/50 focus-visible:outline focus-visible:outline-[#7cc7e8] transition-colors";

export default function AlbumPage({ params }) {
  const { user } = useAuth();

  const rawId = typeof params?.then === "function" ? null : params?.id;
  const [id, setId] = useState(rawId);

  const [album, setAlbum] = useState(null);
  // A saved cover link that no longer loads shows the neutral placeholder.
  const [failedCover, setFailedCover] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [tracklistWaiting, setTracklistWaiting] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [userReview, setUserReview] = useState(null);

  const [activePanel, setActivePanel] = useState(null);
  const saveOpen = activePanel === "save";
  const [ratingError, setRatingError] = useState("");
  const [ambient, setAmbient] = useState(null);
  const loggingRef = useRef(false);
  const [rating, setRating] = useState(null);
  const [reviewText, setReviewText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLogging, setIsLogging] = useState(false);
  const [toast, setToast] = useState(null);
  const [savedSomewhere, setSavedSomewhere] = useState(false);

  useEffect(() => {
    if (params && typeof params.then === "function") {
      params.then((p) => setId(p.id));
    } else if (params?.id) {
      setId(params.id);
    }
  }, [params]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        let data = await api.getAlbumDetails(id);
        if (!cancelled) setAlbum(data);
        if (!cancelled) setLoading(false);
        // A quota pause is not an error: keep the basic details on screen and
        // ask for the tracklist again by itself, a bounded number of times.
        for (let n = 0; !cancelled && isTracklistPaused(data); n++) {
          const seconds = tracklistRetryDelay(data.retryAfter, n);
          if (seconds === null) break;
          setTracklistWaiting(true);
          await new Promise((resolve) => setTimeout(resolve, (seconds + tracklistRetryJitter(seconds)) * 1000));
          if (cancelled) return;
          try {
            data = await api.getAlbumDetails(id);
            if (!cancelled) setAlbum(data);
          } catch {
            // A transient network/server error must not end the wait: keep the
            // basic details and ask again on the next round.
          }
        }
      } catch (err) {
        console.error("Error loading album:", err);
        if (!cancelled) setError({ status: err.status });
      } finally {
        if (!cancelled) {
          setLoading(false);
          setTracklistWaiting(false);
        }
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const fetchReviews = async () => {
      try {
        const data = await api.getAlbumReviews(id);
        if (cancelled) return;

        setReviews(data.reviews || []);
        const myReview = user ? data.reviews?.find((r) => r.user.id === user.id) || null : null;
        setUserReview(myReview);
        setRating(myReview?.rating ?? null);
        setReviewText(myReview?.reviewText || "");
      } catch (err) {
        console.error("Error loading reviews:", err);
      }
    };

    fetchReviews();
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  useEffect(() => {
    if (!user || !id) {
      setSavedSomewhere(false);
      return;
    }
    if (saveOpen) return;
    let cancelled = false;

    api
      .getUserListsForAlbum(user.id, id)
      .then((data) => {
        if (cancelled) return;
        setSavedSomewhere((data.lists || []).some((l) => l.containsAlbum));
      })
      .catch(() => {
        if (!cancelled) setSavedSomewhere(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, id, saveOpen]);

  useEffect(() => {
    if (loading || !album) return;
    if (typeof window === "undefined") return;

    const hash = window.location.hash;
    if (!hash || hash === "#") return;

    const tryScroll = () => {
      const el = document.getElementById(hash.slice(1));
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.add("ring-2", "ring-[#7cc7e8]/50", "rounded-xl");
      setTimeout(() => {
        el.classList.remove("ring-2", "ring-[#7cc7e8]/50");
      }, 2200);
      return true;
    };

    if (tryScroll()) return undefined;

    const t = requestAnimationFrame(() => {
      if (!tryScroll()) setTimeout(tryScroll, 120);
    });
    return () => cancelAnimationFrame(t);
  }, [loading, album, reviews]);

  const handleQuickLog = async () => {
    if (!user || !album || loggingRef.current) return;
    loggingRef.current = true;
    setIsLogging(true);
    try {
      await api.registerListen(album.id, user.id, null, null);
      setToast({ message: "Listen logged!", type: "success" });
    } catch (err) {
      console.error(err);
      setToast({
        message: err.message || "Could not log listen",
        type: "error",
      });
    } finally {
      loggingRef.current = false;
      setIsLogging(false);
    }
  };

  const handleSubmitRating = async (e) => {
    e.preventDefault();
    if (!user || !album || isSubmitting) return;
    setRatingError("");

    if (!rating || rating < 1 || rating > 10) {
      setRatingError("Please choose a rating from 1 to 10");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await api.createReview(
        album.id,
        rating,
        reviewText.trim() || null
      );
      const newReview = result.review;

      setReviews((prev) => {
        const filtered = prev.filter((r) => r.user.id !== user.id);
        const previous = prev.find((r) => r.user.id === user.id);
        return [
          { ...newReview, voteScore: previous?.voteScore ?? 0 },
          ...filtered,
        ];
      });
      setUserReview(newReview);

      setToast({
        message: userReview ? "Rating updated!" : "Rating saved!",
        type: "success",
      });
      setActivePanel(null);
    } catch (err) {
      console.error(err);
      setRatingError(err.message || "Could not save rating");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading || !id) {
    return (
      <div className="flex flex-col min-h-screen bg-[#0a0f16]">
        <Header user={user} />
        <AlbumSkeleton />
      </div>
    );
  }

  if (error || !album) {
    // The API answers 400 for an id that can't be an album.
    const badLink = error?.status === 400 || error?.status === 404;
    return (
      <div className="flex flex-col min-h-screen bg-[#0a0f16]">
        <Header user={user} />
        <StatusScreen
          title={badLink ? "Album not found" : "This album didn't load"}
          description={
            badLink
              ? "This link doesn't point to an album. Search for it by title or artist."
              : "The album details are unavailable right now. Try again in a moment."
          }
        >
          {!badLink && (
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={primaryAction}>
              Try again
            </button>
          )}
          <Link href="/search" className={badLink ? primaryAction : secondaryAction}>
            Search albums
          </Link>
        </StatusScreen>
        <Footer />
      </div>
    );
  }

  const averageRating = averageAlbumRating(reviews);
  const groupedTracks = groupTracksByDisc(album.tracks);
  const closePanel = () => setActivePanel(null);
  const openRate = () => { setRatingError(""); setActivePanel("rate"); };
  const cover = album.coverUrl && album.coverUrl !== failedCover ? album.coverUrl : null;
  const ambientColor = ambient?.url === cover ? ambient.color : null;

  function readCoverColor(event) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      context.drawImage(event.currentTarget, 0, 0, 32, 32);
      const color = coverAmbientColor(context.getImageData(0, 0, 32, 32).data);
      if (color) setAmbient({ url: cover, color });
    } catch { /* cross-origin image: keep the blurred-cover fallback */ }
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff] relative min-w-0">
      <Header user={user} />

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {activePanel === "options" && <AlbumOptions album={album} onClose={closePanel} onToast={setToast} />}
      {user && saveOpen && <SaveToListModal open={true} onClose={closePanel}
        userId={user.id} albumId={album.id} />}
      {user && activePanel === "rate" && (
        <AlbumDialog title="Rate & review" onClose={closePanel} busy={isSubmitting}>
          <form onSubmit={handleSubmitRating} className="space-y-3.5 md:space-y-5">
            <div>
              <div className="flex items-baseline justify-between gap-3 mb-1 md:mb-2">
                <span className="text-sm text-stone-400">Your rating</span>
                <output className="text-lg md:text-xl font-bold tabular-nums text-yellow-400">{rating || 0}/10</output>
              </div>
              <StarRating value={rating} onChange={setRating} />
            </div>
            <div>
              <label htmlFor="album-review-text" className="block text-sm font-semibold mb-1.5 md:mb-2">Review <span className="font-normal text-stone-400">(optional)</span></label>
              <textarea id="album-review-text" value={reviewText} rows={3} onChange={(event) => setReviewText(event.target.value)}
                placeholder="What did you think?" disabled={isSubmitting}
                className="w-full bg-[#0a121c] border-[#2a3645] rounded-lg p-2.5 md:p-3 leading-relaxed focus:border-[#7cc7e8] resize-y min-h-[88px] md:min-h-[120px]" />
            </div>
            {ratingError && <p role="alert" className="text-sm text-red-300 break-words">{ratingError}</p>}
            <button type="submit" disabled={isSubmitting || !rating}
              className="w-full min-h-[44px] md:min-h-[50px] rounded-lg bg-[#7cc7e8] text-[#0a121c] text-sm md:text-base font-semibold hover:bg-[#a5d8f0] focus-visible:outline focus-visible:outline-[#f0f9ff]">
              {isSubmitting ? "Saving..." : userReview ? "Update rating" : "Save rating"}
            </button>
          </form>
        </AlbumDialog>
      )}

      <div className="relative flex-1 isolate min-w-0">
        {cover && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[660px] md:h-[520px] pointer-events-none overflow-hidden -z-10">
            {ambientColor ? (
              <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 45% 0%, ${ambientColor} 0%, transparent 78%), linear-gradient(to bottom, ${ambientColor}, #0a0f16 95%)` }} />
            ) : (
              <>
                <div className="absolute inset-0 bg-cover bg-center scale-125 blur-3xl opacity-65"
                  style={{ backgroundImage: `url(${cover})` }} />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f16]/45 via-[#0a0f16]/70 to-[#0a0f16]" />
              </>
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f16]/15 via-[#0a0f16]/35 to-[#0a0f16]" />
          </div>
        )}

        <main className="w-full max-w-5xl mx-auto px-4 sm:px-5 md:px-6 pt-6 md:pt-7 pb-10 md:pb-9 min-w-0">
          <div className="relative flex flex-col md:flex-row md:items-center gap-5 md:gap-8 mb-7 md:mb-5 min-w-0">
            <button type="button" onClick={() => setActivePanel("options")} aria-label="Album options" title="Album options"
              aria-haspopup="dialog" className="md:hidden absolute top-0 right-0 z-10 w-11 h-11 inline-flex items-center justify-center rounded-full bg-[#0a121c]/80 text-[#f0f9ff] focus-visible:outline focus-visible:outline-[#7cc7e8]">
              <AlbumIcon name="more" />
            </button>
            <div className="w-[64%] max-w-[280px] mx-auto md:mx-0 md:w-[26%] md:shrink-0 aspect-square rounded-xl overflow-hidden border border-[#2a3645] bg-[#1f2b3a] shadow-lg shadow-black/30">
              {cover ? (
                <Image onError={() => setFailedCover(cover)} onLoad={readCoverColor}
                  src={cover} alt={album.title} width={400} height={400} priority
                  sizes="(max-width: 767px) 64vw, 280px" className="w-full h-full object-cover" />
              ) : <div className="w-full h-full flex items-center justify-center text-stone-400 text-sm">No cover</div>}
            </div>

            <div className="flex-1 min-w-0 text-center md:text-left">
              <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] break-words [overflow-wrap:anywhere]">{album.title}</h1>
              <p className="text-base sm:text-lg md:text-xl text-[#7cc7e8] font-medium mt-2 md:mt-3 break-words [overflow-wrap:anywhere]"><ArtistLinks album={album} /></p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2 gap-y-1 mt-2 text-sm md:text-base text-stone-400 tabular-nums">
                {album.releaseDate && album.releaseDate !== "N/A" && <span>{album.releaseDate}</span>}
                {album.totalDuration && <span>{album.releaseDate && album.releaseDate !== "N/A" && <span aria-hidden="true" className="mr-2">·</span>}{album.totalDuration}</span>}
                {averageRating && <span>{(album.releaseDate && album.releaseDate !== "N/A" || album.totalDuration) && <span aria-hidden="true" className="mr-2">·</span>}<span className="text-yellow-400 font-semibold">★ {averageRating}/10</span> <span>({reviews.length})</span></span>}
              </div>
              {album.genres?.length > 0 && <div className="flex flex-wrap justify-center md:justify-start gap-1.5 mt-3">
                {album.genres.map((genre, idx) => <span key={idx} className="bg-[#1f2b3a]/80 border border-[#2a3645] text-stone-300 px-2.5 py-0.5 rounded-full text-xs capitalize break-words [overflow-wrap:anywhere]">{genre}</span>)}
              </div>}

              <div className="mt-5 md:mt-6 flex flex-nowrap md:flex-wrap gap-2 sm:gap-3 items-center min-w-0">
                {user ? (
                  <>
                    <button type="button" onClick={handleQuickLog} disabled={isLogging}
                      className="flex flex-1 md:flex-none min-w-0 min-h-[50px] items-center justify-center gap-2 px-3 md:px-5 rounded-xl bg-[#7cc7e8] text-[#0a121c] font-semibold text-sm sm:text-base hover:bg-[#a5d8f0] focus-visible:outline focus-visible:outline-[#f0f9ff]">
                      <AlbumIcon name="plus" className="w-5 h-5 shrink-0" /> {isLogging ? "Logging..." : "Log listen"}
                    </button>
                    <button type="button" onClick={openRate} aria-label={userReview ? `Update rating, ${userReview.rating} out of 10` : "Rate & review"}
                      title={userReview ? "Update rating" : "Rate & review"} aria-haspopup="dialog" className={secondary + " shrink-0 w-[50px] md:w-auto"}>
                      <AlbumIcon name="star" filled={Boolean(userReview)} className={`w-6 h-6 md:w-5 md:h-5 ${userReview ? "text-yellow-400" : ""}`} />
                      <span className="hidden md:inline whitespace-nowrap">{userReview ? `Rate · ${userReview.rating}/10` : "Rate & review"}</span>
                    </button>
                    <button type="button" onClick={() => setActivePanel("save")} aria-label={savedSomewhere ? "Saved to list, manage lists" : "Save to list"} title="Save to list"
                      aria-haspopup="dialog" className={secondary + " shrink-0 w-[50px] md:w-auto"}>
                      <AlbumIcon name="bookmark" filled={savedSomewhere} className={`w-6 h-6 md:w-5 md:h-5 ${savedSomewhere ? "text-[#7cc7e8]" : ""}`} />
                      <span className="hidden md:inline whitespace-nowrap">{savedSomewhere ? "Saved" : "Save to list"}</span>
                    </button>
                  </>
                ) : <Link href="/auth/login" className="min-h-[44px] flex items-center justify-center text-[#7cc7e8] hover:underline mx-auto md:mx-0">Log in to log this album</Link>}
                <button type="button" onClick={() => setActivePanel("options")} aria-label="Album options" title="Album options" aria-haspopup="dialog"
                  className={secondary.replace("inline-flex ", "") + " hidden md:inline-flex w-[50px] !px-0 shrink-0"}>
                  <AlbumIcon name="more" />
                </button>
              </div>
            </div>
          </div>

          <section aria-label="Tracklist" className="mb-7 md:mb-6 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-[#2a3645]">
              <h2 className="text-xl md:text-2xl font-bold py-2">Tracklist</h2>
              {album.spotifyUrl && (
                <a href={album.spotifyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-stone-300 hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-[#7cc7e8]">
                  Open in Spotify <AlbumIcon name="external" className="w-4 h-4 shrink-0" />
                </a>
              )}
            </div>
            {(!album.tracks || album.tracks.length === 0) && (
              <p className="text-sm text-stone-400 py-3">
                {tracklistWaiting && isTracklistPaused(album)
                  ? "Loading tracklist…"
                  : "Tracklist temporarily unavailable. Basic album details are shown."}
                {!tracklistWaiting && isTracklistPaused(album) && (
                  <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-2 min-h-[44px] underline hover:text-stone-300">Try again</button>
                )}
              </p>
            )}
            {album.metadataStatus === "partial" && <p className="text-sm text-stone-400 py-3">Partial tracklist · additional songs may be unavailable right now.</p>}
            {groupedTracks.discs.map(({ disc, tracks: discTracks }) => (
              <div key={disc}>
                {groupedTracks.multi && <h3 className="text-sm font-semibold text-stone-400 py-3 md:py-2 border-b border-[#2a3645]">Disc {disc}</h3>}
                <ol>
                  {discTracks.map((track, index) => (
                    <li key={index} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] sm:grid-cols-[2rem_minmax(0,1fr)_auto] md:grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 md:gap-2 min-h-[52px] md:min-h-[40px] py-3 md:py-1.5 border-b border-[#2a3645]">
                      <span className="text-sm text-stone-400 tabular-nums">{index + 1}</span>
                      <span className="text-base font-medium leading-snug break-words [overflow-wrap:anywhere]">{track.name}</span>
                      <span className="text-sm text-stone-400 tabular-nums whitespace-nowrap">{track.duration}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>

          <ReviewsSection reviews={reviews} user={user} onToast={setToast} />
        </main>
      </div>
      <Footer />
    </div>
  );
}
