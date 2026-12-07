"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProfileSocialLinks from "@/components/profile/ProfileSocialLinks";
import ProfileShortcuts from "@/components/profile/ProfileShortcuts";
import { iconButton, panel, primaryButton, secondaryButton } from "@/components/ui";

const GearIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </svg>
);

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]";
// Pointer devices do not need 44px buttons; wide screens get a quieter size.
const compact = "md:min-h-[38px] md:px-4";

export default function ProfileHeaderCard({
  profileData,
  profileStats,
  displayName,
  isOwner,
  isPrivateLocked,
  actionLoading,
  shareCopied,
  onShare,
  onFollowToggle,
  onEditProfile,
}) {
  const router = useRouter();
  if (!profileData) return null;

  const hasLinks = Boolean(
    profileData.website ||
      profileData.instagram ||
      profileData.twitter ||
      profileData.rym
  );

  const gear = (
    <Link
      href="/settings/profile"
      aria-label="Settings"
      className={`${iconButton} ${focusRing} md:h-[38px] md:w-[38px]`}
    >
      <GearIcon />
    </Link>
  );

  const followLink = (path, count, label) => (
    <button
      type="button"
      onClick={() => router.push(`/${profileData.username}/${path}`)}
      disabled={isPrivateLocked}
      className={`min-h-[44px] text-sm md:min-h-[36px] ${focusRing} ${
        isPrivateLocked ? "cursor-default opacity-80" : "hover:opacity-80"
      }`}
    >
      <strong className="font-semibold text-[#f0f9ff]">{count || 0}</strong>{" "}
      <span className="text-stone-400">{label}</span>
    </button>
  );

  return (
    <div className="w-full max-w-5xl mx-auto px-5 md:px-6 pt-6 md:pt-8 animate-in fade-in duration-500">

      {/* Phones stack everything. Wide screens use two columns: identity and bio on the left,
          actions and favorites on the right. */}
      <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:grid-rows-[auto_1fr] md:items-start md:gap-x-8 md:gap-y-3">
        <div className="flex min-w-0 items-center gap-4 md:col-start-1 md:row-start-1 md:gap-5">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-[#1f2b3a] ring-2 ring-[#7cc7e8]/40 md:h-[88px] md:w-[88px]">
            {profileData.avatar_url ? (
              <Image
                src={profileData.avatar_url}
                alt={`Avatar of ${profileData.username}`}
                width={128}
                height={128}
                className="h-full w-full object-cover"
                priority
                sizes="88px"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-[#7cc7e8]">
                {profileData.username?.charAt(0).toUpperCase()}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 break-words text-2xl font-bold leading-tight tracking-tight md:text-[28px]">
              {displayName}
            </h1>
            <p className="truncate text-sm text-stone-400">
              @{profileData.username}
            </p>
            {(profileData.pronouns ||
              (profileData.is_private && !isPrivateLocked)) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {profileData.pronouns && (
                  <span className="rounded-md bg-[#1f2b3a] px-2 py-0.5 text-xs uppercase tracking-wider text-[#7cc7e8]">
                    {profileData.pronouns}
                  </span>
                )}
                {profileData.is_private && !isPrivateLocked && (
                  <span className="rounded-md bg-[#1f2b3a] px-2 py-0.5 text-xs uppercase tracking-wider text-stone-400">
                    Private
                  </span>
                )}
              </div>
            )}
            <div className="mt-1 flex gap-5">
              {followLink("followers", profileData.followers, "Followers")}
              {followLink("following", profileData.following, "Following")}
            </div>
          </div>
          {isOwner && <div className="self-start md:hidden">{gear}</div>}
        </div>

        <div className="flex flex-col md:col-start-2 md:row-span-2 md:row-start-1 md:items-end md:gap-6">
          <div className="grid grid-cols-2 gap-3 md:flex md:shrink-0 md:items-center md:gap-2">
          {isOwner ? (
            <button
              type="button"
              onClick={onEditProfile}
              className={`${secondaryButton} ${focusRing} ${compact}`}
            >
              Edit Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={onFollowToggle}
              disabled={actionLoading}
              className={`${
                profileData.isFollowing ? secondaryButton : primaryButton
              } ${focusRing} ${compact} disabled:opacity-60`}
            >
              {actionLoading
                ? "..."
                : profileData.isFollowing
                  ? "Following"
                  : "Follow"}
            </button>
          )}
          <button
            type="button"
            onClick={onShare}
            className={`${secondaryButton} ${focusRing} ${compact} ${
              shareCopied ? "!text-[#7cc7e8]" : ""
            }`}
          >
            {shareCopied ? "Copied!" : "Share"}
          </button>
          {/* On phones Compare sits in the panel below; wide screens keep it with the actions. */}
          {isOwner && (
            <Link
              href="/compare"
              className={`${secondaryButton} ${focusRing} ${compact} hidden md:inline-flex`}
            >
              Compare
            </Link>
          )}
          {isOwner && <div className="hidden md:block">{gear}</div>}
          </div>

          {/* Wide screens: the favorites sit under the buttons. Phones show them above the tabs. */}
          {!isPrivateLocked && profileData.favorite_albums?.length > 0 && (
            <div className="hidden md:block">
              <p className="mb-2 text-[13px] font-semibold text-stone-400">
                Favorite Albums
              </p>
              <div className="flex gap-3">
                {profileData.favorite_albums.slice(0, 3).map((fav, idx) => (
                  <Link
                    key={idx}
                    href={`/album/${fav.id}`}
                    title={[fav.title, fav.artist].filter(Boolean).join(" · ")}
                    className={`group block w-[112px] ${focusRing}`}
                  >
                    <div className="relative aspect-square overflow-hidden rounded-lg bg-[#1f2b3a] transition-shadow duration-300 group-hover:ring-1 group-hover:ring-[#7cc7e8]/50">
                      {fav.coverUrl && (
                        <Image
                          src={fav.coverUrl}
                          alt=""
                          fill
                          sizes="112px"
                          className="object-cover"
                        />
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-[13px] font-semibold text-[#f0f9ff] transition-colors group-hover:text-[#7cc7e8]">
                      {fav.title}
                    </p>
                    <p className="truncate text-[13px] text-stone-400">
                      {fav.artist}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {!isPrivateLocked && (profileData.bio || hasLinks) && (
          <div className="max-w-xl md:col-start-1 md:row-start-2">
            {profileData.bio && (
              <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-stone-300">
                {profileData.bio}
              </p>
            )}
            <div className="-ml-2.5 mt-1 flex flex-wrap items-center gap-x-1">
              {profileData.website && (
                <a
                  href={profileData.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex min-h-[44px] max-w-full items-center rounded-full px-2.5 text-sm font-medium text-[#7cc7e8] hover:underline ${focusRing}`}
                >
                  <span className="truncate">
                    {profileData.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </span>
                </a>
              )}
              <ProfileSocialLinks profile={profileData} />
            </div>
          </div>
        )}
      </div>

      {/* Phones: counters and tops share one panel. Wide screens use the quiet strip below. */}
      {!isPrivateLocked && (
        <div className={`${panel} mt-5 divide-y divide-[#2a3645] md:hidden`}>
          <div className="grid grid-cols-3 px-2 py-3">
            {profileStats.map((s) => {
              const clickable = typeof s.go === "function";
              const Comp = clickable ? "button" : "div";
              return (
                <Comp
                  key={s.label}
                  type={clickable ? "button" : undefined}
                  onClick={clickable ? s.go : undefined}
                  className={`min-h-[44px] text-center ${focusRing} ${
                    clickable ? "group cursor-pointer" : "cursor-default"
                  }`}
                >
                  <p
                    className={`text-[26px] font-extrabold leading-none tracking-tight transition-colors ${
                      clickable
                        ? "text-[#f0f9ff] group-hover:text-[#7cc7e8]"
                        : "text-stone-300"
                    }`}
                  >
                    {s.value}
                  </p>
                  <p className="mt-1 text-[13px] text-stone-400">
                    {s.label}
                    {s.showPrivateHint && (
                      <span className="block text-xs">private</span>
                    )}
                  </p>
                </Comp>
              );
            })}
          </div>
          <ProfileShortcuts
            username={profileData.username}
            isOwner={isOwner}
            className="p-2"
          />
        </div>
      )}

      {/* Wide screens: figures in a single line; the tops live in the side column. */}
      {!isPrivateLocked && (
        <div className="mt-5 hidden gap-8 border-y border-[#2a3645] py-2.5 md:flex">
          {profileStats.map((s) => {
            const clickable = typeof s.go === "function";
            const Comp = clickable ? "button" : "div";
            return (
              <Comp
                key={s.label}
                type={clickable ? "button" : undefined}
                onClick={clickable ? s.go : undefined}
                className={`flex min-h-[32px] items-baseline gap-2 ${focusRing} ${
                  clickable ? "group cursor-pointer" : "cursor-default"
                }`}
              >
                <span
                  className={`text-lg font-bold tabular-nums transition-colors ${
                    clickable
                      ? "text-[#f0f9ff] group-hover:text-[#7cc7e8]"
                      : "text-stone-300"
                  }`}
                >
                  {s.value}
                </span>
                <span className="text-[13px] text-stone-400">
                  {s.label}
                  {s.showPrivateHint && " · private"}
                </span>
              </Comp>
            );
          })}
        </div>
      )}
    </div>
  );
}
