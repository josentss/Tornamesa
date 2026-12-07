"use client";

import Image from "next/image";
import Link from "next/link";
import { EmptyState } from "@/components/shared";
import HScroll from "@/components/home/HScroll";
import OnThisDay from "@/components/home/OnThisDay";
import YearReadyCard from "@/components/home/YearReadyCard";
import { panel } from "@/components/ui";
import {
  groupOwnHistory,
  groupFriendsFeed,
} from "@/lib/dashboardGroup";

const coverClass =
  "relative aspect-square w-full bg-[#131e2c] rounded-lg overflow-hidden transition-all duration-300 ease-out group-hover:shadow-md group-hover:shadow-black/25 group-hover:ring-1 group-hover:ring-[#7cc7e8]/50";

const AlbumGridCard = ({
  href,
  cover,
  title,
  subtitle,
  rating,
  count,
  footerLeft,
}) => (
  <div className="group flex flex-col w-full min-w-0">
    <Link href={href} className={coverClass}>
      {cover ? (
        <Image
          src={cover}
          alt={title}
          fill
          sizes="(max-width: 767px) 148px, 20vw"
          className="object-cover"
          loading="lazy"
        />
      ) : (
        <div className="w-full h-full bg-[#1f2b3a]" />
      )}
      {rating != null && (
        <span className="absolute top-2 right-2 text-xs font-bold bg-black/70 text-yellow-400 px-1.5 py-0.5 rounded-md">
          ★ {rating}
        </span>
      )}
    </Link>
    <div className="mt-2 min-w-0">
      <Link
        href={href}
        className="block text-sm font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors"
      >
        {title}
      </Link>
      {subtitle && (
        <p className="text-[13px] text-stone-400 truncate">{subtitle}</p>
      )}
      <div className="mt-1.5 flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">{footerLeft}</div>
        {count > 1 && (
          <span className="text-xs font-bold text-[#7cc7e8] bg-[#0a121c] px-1.5 py-0.5 rounded-md flex-shrink-0">
            ×{count}
          </span>
        )}
      </div>
    </div>
  </div>
);

// One tall row for lists of albums (recent activity, friends' reviews).
const AlbumRow = ({ href, cover, title, artist, text, meta, rating, count }) => (
  <Link
    href={href}
    className="group flex min-h-[68px] items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[#1f2b3a]"
  >
    <div className="relative h-[52px] w-[52px] flex-shrink-0 overflow-hidden rounded-[10px] bg-[#1f2b3a]">
      {cover && (
        <Image
          src={cover}
          alt=""
          fill
          sizes="52px"
          className="object-cover"
          loading="lazy"
        />
      )}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-base font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors">
        {title}
      </p>
      <p className="text-[13px] text-stone-400 truncate">{artist}</p>
      {text && (
        <p className="mt-0.5 text-[13px] text-stone-400 line-clamp-2">{text}</p>
      )}
      {meta && <p className="mt-0.5 text-[13px] text-stone-400 truncate">{meta}</p>}
    </div>
    <div className="flex flex-shrink-0 items-center gap-2 self-start pt-1">
      {rating != null && (
        <span className="text-sm font-semibold text-yellow-400">★ {rating}</span>
      )}
      {count > 1 && (
        <span className="text-xs font-bold text-[#7cc7e8]">×{count}</span>
      )}
    </div>
  </Link>
);

const Section = ({ title, subtitle, href, linkLabel, children }) => (
  <section className="min-w-0">
    {/* Same minimum height with or without a link, so side-by-side headings line up. */}
    <div className="flex min-h-[44px] items-end justify-between gap-3 mb-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-[#f0f9ff]">
          {title}
        </h2>
        {subtitle && <p className="text-sm text-stone-400 mt-0.5">{subtitle}</p>}
      </div>
      {href && (
        <Link
          href={href}
          className="flex min-h-[44px] flex-shrink-0 items-center text-sm font-semibold text-[#7cc7e8] hover:underline"
        >
          {linkLabel}
        </Link>
      )}
    </div>
    {children}
  </section>
);

// Covers scale with the screen so about two and a half show on a phone and the row clearly scrolls.
const stripItemClass = "w-[clamp(112px,34vw,148px)] flex-shrink-0";
// Wide screens: six covers per row (four on tablets, where the extra two are hidden).
const gridClass =
  "hidden md:grid md:grid-cols-4 lg:grid-cols-6 gap-4 max-lg:[&>*:nth-child(n+5)]:hidden";
const rowsPanel = `${panel} overflow-hidden divide-y divide-[#2a3645]`;

export default function DashboardView({
  username,
  feed,
  ownHistory,
  stats,
  friendsReviews,
  monthlyTop,
  toListen,
  dataReady,
  onThisDay,
}) {
  const ownGrouped = groupOwnHistory(ownHistory);
  const friendsGrouped = groupFriendsFeed(feed);
  const friendsSix = friendsGrouped.slice(0, 6);
  const reviewsSix = (friendsReviews || []).slice(0, 6);
  const topSix = (monthlyTop || []).slice(0, 6);
  const toListenItems = (toListen?.items || toListen?.albums || []).slice(0, 6);

  const monthLabel = new Date().toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  const toListenCard = (item, i, wrap) => {
    const id = item.album_id || item.spotify_id || item.id || item.album?.id;
    const cover =
      item.cover || item.cover_url || item.album?.cover || item.album?.cover_url;
    const title = item.title || item.album?.title || "Album";
    const artist = item.artist || item.album?.artist || "";
    const href =
      id && !String(id).startsWith("preview") ? `/album/${id}` : "#";
    const card = (
      <AlbumGridCard
        key={wrap ? undefined : id || i}
        href={href}
        cover={cover}
        title={title}
        subtitle={artist}
      />
    );
    return wrap ? (
      <div key={id || i} className={stripItemClass}>
        {card}
      </div>
    ) : (
      card
    );
  };

  const renderTopCard = (entry, i, fixed) => {
    const id = entry.id || entry.album_id || entry.albumId;
    const cover = entry.cover || entry.cover_url || entry.album?.cover;
    const title = entry.title || entry.album?.title || "Album";
    const count = entry.count ?? entry.listen_count ?? entry.listens;
    return (
      <Link
        key={id || i}
        href={id ? `/album/${id}` : "#"}
        className={fixed ? `${stripItemClass} group block` : "group min-w-0"}
      >
        <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#131e2c] transition-all duration-300 ease-out group-hover:shadow-md group-hover:shadow-black/25 group-hover:ring-1 group-hover:ring-[#7cc7e8]/50">
          {cover ? (
            <Image
              src={cover}
              alt=""
              fill
              sizes={fixed ? "148px" : "20vw"}
              className="object-cover"
              loading={i < 3 ? "eager" : "lazy"}
            />
          ) : (
            <div className="w-full h-full bg-[#1f2b3a]" />
          )}
        </div>
        <p className="mt-2 text-sm font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors">
          {title}
        </p>
        <p className="text-[13px] text-stone-400">
          #{i + 1}
          {count != null && ` · ${count} plays`}
        </p>
      </Link>
    );
  };

  const friendFooter = (item) => (
    <Link
      href={`/${item.username}`}
      className="flex items-center gap-1.5 min-w-0"
    >
      <div className="w-6 h-6 rounded-full overflow-hidden bg-[#1f2b3a] flex-shrink-0 flex items-center justify-center">
        {item.avatar_url ? (
          <Image
            src={item.avatar_url}
            alt=""
            width={24}
            height={24}
            className="object-cover w-full h-full"
          />
        ) : (
          <span className="text-xs font-bold text-[#7cc7e8]">
            {(item.username || "?").charAt(0).toUpperCase()}
          </span>
        )}
      </div>
      <span className="text-[13px] text-stone-400 hover:text-[#f0f9ff] truncate transition-colors">
        {item.username}
      </span>
    </Link>
  );

  const friendCard = (item) => (
    <AlbumGridCard
      key={item.key}
      href={`/album/${item.album_id}`}
      cover={item.album_cover}
      title={item.album_title}
      subtitle={item.artist_name}
      rating={item.rating}
      count={item.count}
      footerLeft={friendFooter(item)}
    />
  );

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-5 md:px-6 py-5 md:py-10 space-y-7 md:space-y-10 overflow-x-hidden">
      <div className="pt-1">
        <h1 className="text-2xl md:text-[28px] font-bold tracking-tight text-[#f0f9ff] leading-snug break-words">
          {username ? (
            <>
              Welcome back,{" "}
              <span className="text-[#7cc7e8]">@{username}</span>
            </>
          ) : (
            "Welcome back"
          )}
        </h1>
        {(stats?.monthlyListens != null || stats?.yearlyListens != null) && (
          <p className="text-sm text-stone-400 mt-1">
            <span className="font-medium tabular-nums">
              {stats?.monthlyListens ?? 0}
            </span>{" "}
            albums this month
            <span className="mx-1.5">·</span>
            <span className="font-medium tabular-nums">
              {stats?.yearlyListens ?? 0}
            </span>{" "}
            this year
            {typeof toListen?.itemCount === "number" &&
              toListen.itemCount > 0 && (
                <>
                  <span className="mx-1.5">·</span>
                  <span className="font-medium tabular-nums">
                    {toListen.itemCount}
                  </span>{" "}
                  to listen
                </>
              )}
          </p>
        )}
      </div>

      <YearReadyCard username={username} />

      {dataReady && topSix.length > 0 && (
        <Section
          title="This month"
          subtitle={monthLabel}
          href={username ? `/${username}/monthly-top` : null}
          linkLabel="Full top"
        >
          <HScroll
            resetKey={topSix.map((e) => e.id || e.album_id || "").join(",")}
          >
            {topSix.map((e, i) => renderTopCard(e, i, true))}
          </HScroll>
          <div className={gridClass}>
            {topSix.map((e, i) => renderTopCard(e, i, false))}
          </div>
        </Section>
      )}

      <Section
        title="Friends activity"
        href="/discover"
        linkLabel="Discover"
      >
        {friendsGrouped.length > 0 ? (
          <>
            <HScroll resetKey={friendsGrouped.map((x) => x.key).join(",")}>
              {friendsGrouped.map((item) => (
                <div key={item.key} className={stripItemClass}>
                  {friendCard(item)}
                </div>
              ))}
            </HScroll>
            <div className={gridClass}>
              {friendsSix.map(friendCard)}
            </div>
          </>
        ) : dataReady ? (
          <EmptyState
            title="No friend activity yet"
            description="Follow people to see what they log."
            actionLabel="Discover people"
            actionHref="/discover"
          />
        ) : null}
      </Section>

      {dataReady && onThisDay && <OnThisDay data={onThisDay} />}

      {dataReady && toListenItems.length > 0 && (
        <Section
          title="To listen"
          href={username ? `/${username}?tab=lists` : null}
          linkLabel="All lists"
        >
          <HScroll
            resetKey={toListenItems
              .map((x) => x.id || x.album_id || "")
              .join(",")}
          >
            {toListenItems.map((item, i) => toListenCard(item, i, true))}
          </HScroll>
          <div className={gridClass}>
            {toListenItems.map((item, i) => toListenCard(item, i, false))}
          </div>
        </Section>
      )}

      <div className="grid gap-7 md:gap-6 md:grid-cols-2 items-start">
        <Section title="Your recent activity" href="/diary" linkLabel="Diary">
          {ownGrouped.length > 0 ? (
            <div className={rowsPanel}>
              {ownGrouped.map((entry) => (
                <AlbumRow
                  key={entry.key}
                  href={`/album/${entry.album.id}`}
                  cover={entry.album.cover}
                  title={entry.album.title}
                  artist={entry.album.artist}
                  rating={entry.rating}
                  count={entry.count}
                />
              ))}
            </div>
          ) : dataReady ? (
            <EmptyState
              title="No listens yet"
              description="Search an album and log your first listen."
              actionLabel="Search albums"
              actionHref="/search"
            />
          ) : null}
        </Section>

        <Section title="Reviews from friends">
          {reviewsSix.length > 0 ? (
            <div className={rowsPanel}>
              {reviewsSix.map((review) => (
                <AlbumRow
                  key={review.id}
                  href={`/album/${review.album.id}?from=${encodeURIComponent(review.username || "")}&review=${review.id}#review-${review.id}`}
                  cover={review.album.cover}
                  title={review.album.title}
                  artist={review.album.artist}
                  text={review.reviewText}
                  meta={`@${review.username}`}
                  rating={review.rating}
                />
              ))}
            </div>
          ) : dataReady ? (
            <EmptyState
              title="No reviews from friends yet"
              description="When people you follow rate albums, they show up here."
            />
          ) : null}
        </Section>
      </div>
    </main>
  );
}
