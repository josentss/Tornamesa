"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProfileSocialLinks from "@/components/profile/ProfileSocialLinks";
import { iconButton, primaryButton, secondaryButton } from "@/components/ui";

const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const GearIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </Icon>
);

const PencilIcon = () => (
  <Icon>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
  </Icon>
);

const ShareIcon = () => (
  <Icon>
    <path d="M4 12v7a2 2 0 002 2h12a2 2 0 002-2v-7" />
    <path d="M16 6l-4-4-4 4" />
    <path d="M12 2v13" />
  </Icon>
);

const CheckIcon = () => (
  <Icon>
    <path d="M20 6L9 17l-5-5" />
  </Icon>
);

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]";
// Pointer devices do not need 44px buttons; wide screens get a quieter size.
const compact = "md:min-h-[38px] md:px-4";
// Icon-only action for phones: no background, like the top corner icons of music apps.
const ghostIcon = `inline-flex h-11 w-11 items-center justify-center rounded-lg text-stone-300 transition-colors hover:bg-[#1f2b3a] hover:text-[#7cc7e8] ${focusRing}`;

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

  // Followers, Following and the listening counters share one look, so the row reads as one line.
  const followLink = (path, count, label) => (
    <button
      type="button"
      onClick={() => router.push(`/${profileData.username}/${path}`)}
      disabled={isPrivateLocked}
      className={`inline-flex min-h-[44px] items-center gap-1 text-sm md:min-h-[36px] ${focusRing} ${
        isPrivateLocked ? "cursor-default opacity-80" : "hover:opacity-80"
      }`}
    >
      <strong className="font-semibold text-[#f0f9ff]">{count || 0}</strong>
      <span className="text-stone-400">{label}</span>
    </button>
  );

  const followLabel = actionLoading
    ? "..."
    : profileData.isFollowing
      ? "Following"
      : "Follow";

  const shareButtonIcon = (
    <button
      type="button"
      onClick={onShare}
      aria-label={shareCopied ? "Link copied" : "Share profile"}
      title="Share profile"
      className={`${ghostIcon} ${shareCopied ? "!text-[#7cc7e8]" : ""}`}
    >
      {shareCopied ? <CheckIcon /> : <ShareIcon />}
    </button>
  );

  return (
    <div className="w-full max-w-5xl mx-auto px-5 md:px-6 pt-3 md:pt-8 animate-in fade-in duration-500">

      {/* Phones: icons on top, then identity, bio, and a plain stats strip.
          Wide screens: two columns. Identity, bio and figures on the left (the figures line up
          with the bottom of the favorites); actions and favorites on the right. */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:grid-rows-[auto_auto_1fr] md:items-start md:gap-x-8 md:gap-y-4">
        <div className="flex flex-col md:col-start-2 md:row-span-3 md:row-start-1 md:items-end md:gap-6">
          {/* Phones: actions as icons in one row. */}
          <div className="-mr-3 flex items-center justify-end gap-1 md:hidden">
            {isOwner ? (
              <>
                <button
                  type="button"
                  onClick={onEditProfile}
                  aria-label="Edit profile"
                  title="Edit profile"
                  className={ghostIcon}
                >
                  <PencilIcon />
                </button>
                {shareButtonIcon}
                <Link
                  href="/settings/profile"
                  aria-label="Settings"
                  title="Settings"
                  className={ghostIcon}
                >
                  <GearIcon />
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onFollowToggle}
                  disabled={actionLoading}
                  className={`mr-2 inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${focusRing} ${
                    profileData.isFollowing
                      ? "bg-[#1f2b3a] text-[#f0f9ff]"
                      : "bg-[#7cc7e8] text-[#0a0f16]"
                  }`}
                >
                  {followLabel}
                </button>
                {shareButtonIcon}
              </>
            )}
            <span className="sr-only" aria-live="polite">
              {shareCopied ? "Link copied" : ""}
            </span>
          </div>

          {/* Wide screens: labeled buttons. */}
          <div className="hidden md:flex md:shrink-0 md:items-center md:gap-2">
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
                {followLabel}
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
            {isOwner && (
              <Link
                href="/compare"
                className={`${secondaryButton} ${focusRing} ${compact}`}
              >
                Compare
              </Link>
            )}
            {isOwner && gear}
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

        <div className="flex min-w-0 items-center gap-4 md:col-start-1 md:row-start-1 md:gap-5">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-[#1f2b3a] ring-2 ring-[#7cc7e8]/40 md:h-24 md:w-24">
            {profileData.avatar_url ? (
              <Image
                src={profileData.avatar_url}
                alt={`Avatar of ${profileData.username}`}
                width={128}
                height={128}
                className="h-full w-full object-cover"
                priority
                sizes="96px"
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
            {/* Phones: followers under the name. Wide screens: they join the row of figures. */}
            <div className="mt-0.5 flex gap-5 md:hidden">
              {followLink("followers", profileData.followers, "Followers")}
              {followLink("following", profileData.following, "Following")}
            </div>
          </div>
        </div>

        {!isPrivateLocked && (profileData.bio || hasLinks) && (
          <div className="max-w-xl md:col-start-1 md:row-start-2">
            {profileData.bio && (
              <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-stone-300">
                {profileData.bio}
              </p>
            )}
            <div className="-mb-2 -ml-2.5 mt-1 flex flex-wrap items-center gap-x-1">
              {profileData.website && (
                <a
                  href={profileData.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex min-h-[44px] max-w-full items-center rounded-lg px-2.5 text-sm font-medium text-[#7cc7e8] hover:underline ${focusRing}`}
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

        {/* Phones: three figures spread across the width, between two hairlines. */}
        {!isPrivateLocked && (
          <div className="grid grid-cols-3 divide-x divide-[#2a3645] border-y border-[#2a3645] md:hidden">
            {profileStats.map((s) => {
              const clickable = typeof s.go === "function";
              const Comp = clickable ? "button" : "div";
              return (
                <Comp
                  key={s.label}
                  type={clickable ? "button" : undefined}
                  onClick={clickable ? s.go : undefined}
                  className={`flex min-h-[64px] flex-col items-center justify-center px-1 text-center ${focusRing} ${
                    clickable ? "group cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span
                    className={`text-xl font-bold leading-none tabular-nums transition-colors ${
                      clickable
                        ? "text-[#f0f9ff] group-hover:text-[#7cc7e8]"
                        : "text-stone-300"
                    }`}
                  >
                    {s.value}
                  </span>
                  <span className="mt-1.5 text-[13px] text-stone-400">
                    {s.label}
                    {s.showPrivateHint && (
                      <span className="block text-xs">private</span>
                    )}
                  </span>
                </Comp>
              );
            })}
          </div>
        )}

        {/* Wide screens: one row for followers and listening figures, level with the favorites. */}
        <div className="hidden items-center gap-x-5 md:col-start-1 md:row-start-3 md:flex md:self-end">
          {followLink("followers", profileData.followers, "Followers")}
          {followLink("following", profileData.following, "Following")}
          {!isPrivateLocked && (
            <>
              <span aria-hidden="true" className="h-4 w-px bg-[#2a3645]" />
              {profileStats.map((s) => {
                const clickable = typeof s.go === "function";
                const Comp = clickable ? "button" : "div";
                return (
                  <Comp
                    key={s.label}
                    type={clickable ? "button" : undefined}
                    onClick={clickable ? s.go : undefined}
                    className={`inline-flex min-h-[36px] items-center gap-1 text-sm ${focusRing} ${
                      clickable ? "cursor-pointer hover:opacity-80" : "cursor-default"
                    }`}
                  >
                    <strong className="font-semibold text-[#f0f9ff]">
                      {s.value}
                    </strong>
                    <span className="text-stone-400">
                      {s.label}
                      {s.showPrivateHint && " · private"}
                    </span>
                  </Comp>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
