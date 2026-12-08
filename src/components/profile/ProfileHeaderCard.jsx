"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProfileFigures from "@/components/profile/ProfileFigures";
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

// The profile header: one block that holds who the person is and their three listening figures,
// so nothing floats on its own. Phones show it plain on the page background; wide screens frame it
// as a single panel across the full width, with the same border the Yearly Top panels use.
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
    <div className="animate-in fade-in duration-500 md:rounded-xl md:border md:border-[#2a3645] md:bg-[#131e2c] md:p-6">
      {/* One grid for both sizes.
          Phones: avatar | name block | icon column, and the bio under the avatar, beside the icons.
          Wide screens: avatar | name block | actions, with the bio and links under the name block,
          so the identity reads as one column and the actions stay alone at the right edge. */}
      <div className="grid grid-cols-[72px_minmax(0,1fr)_44px] grid-rows-[auto_1fr] gap-x-3.5 gap-y-3 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-6 md:gap-y-2">
        <div className="relative col-start-1 row-start-1 h-[72px] w-[72px] self-center overflow-hidden rounded-full bg-[#1f2b3a] ring-2 ring-[#7cc7e8]/40 md:row-span-2 md:h-[104px] md:w-[104px] md:self-start">
          {profileData.avatar_url ? (
            <Image
              src={profileData.avatar_url}
              alt={`Avatar of ${profileData.username}`}
              width={128}
              height={128}
              className="h-full w-full object-cover"
              priority
              sizes="104px"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-[#7cc7e8]">
              {profileData.username?.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <div className="col-start-2 row-start-1 min-w-0 self-center md:self-start">
          <h1 className="line-clamp-2 break-words text-2xl font-bold leading-tight tracking-tight md:text-[32px]">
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
          <div className="mt-0.5 flex gap-5">
            {followLink("followers", profileData.followers, "Followers")}
            {followLink("following", profileData.following, "Following")}
          </div>
        </div>

        {/* Phones: actions as icons in a column, beside the identity. */}
        <div className="col-start-3 row-span-2 row-start-1 -mr-3 flex flex-col self-start md:hidden">
          {isOwner && (
            <button
              type="button"
              onClick={onEditProfile}
              aria-label="Edit profile"
              title="Edit profile"
              className={ghostIcon}
            >
              <PencilIcon />
            </button>
          )}
          {shareButtonIcon}
          {isOwner && (
            <Link
              href="/settings/profile"
              aria-label="Settings"
              title="Settings"
              className={ghostIcon}
            >
              <GearIcon />
            </Link>
          )}
          <span className="sr-only" aria-live="polite">
            {shareCopied ? "Link copied" : ""}
          </span>
        </div>

        {/* Wide screens: labeled buttons at the top right of the header. */}
        <div className="hidden md:col-start-3 md:row-start-1 md:flex md:items-center md:gap-2 md:self-start">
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
          {isOwner && gear}
        </div>

        {!isPrivateLocked && (profileData.bio || hasLinks) && (
          <div className="col-span-2 col-start-1 row-start-2 min-w-0 md:col-start-2 md:max-w-xl">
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
      </div>

      {/* Phones: a clear Follow button on other people's profiles. */}
      {!isOwner && (
        <button
          type="button"
          onClick={onFollowToggle}
          disabled={actionLoading}
          className={`mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 md:hidden ${focusRing} ${
            profileData.isFollowing
              ? "bg-[#1f2b3a] text-[#f0f9ff]"
              : "bg-[#7cc7e8] text-[#0a0f16]"
          }`}
        >
          {followLabel}
        </button>
      )}

      {/* The three listening figures close the header. Phones: between two hairlines. Wide screens:
          under a single hairline inside the panel, so they belong to the person above them. */}
      {!isPrivateLocked && (
        <ProfileFigures
          stats={profileStats}
          className="mt-4 border-y border-[#2a3645] md:mt-6 md:border-b-0 md:pt-5"
        />
      )}
    </div>
  );
}
