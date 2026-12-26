"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProfileSocialLinks from "@/components/profile/ProfileSocialLinks";
import { iconButton, primaryButton, secondaryButton } from "@/components/ui";
import { parseWebsite } from "@/lib/profileInput.mjs";

const GearIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </svg>
);

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]";

// The profile header: who the person is and what they can do here, on the page background (no card
// around it). Centered on phones and tablets; on wide screens the avatar sits beside the name and
// everything is left-aligned. The listening figures, the favorites and the two columns of the page
// come right after it, in ProfileTabsPanel.
export default function ProfileHeaderCard({
  profileData,
  displayName,
  isOwner,
  isPrivateLocked,
  actionLoading,
  shareCopied,
  onShare,
  onFollowToggle,
  onEditProfile,
  split = true,
}) {
  const router = useRouter();
  if (!profileData) return null;

  const followLink = (path, count, label) => (
    <button
      type="button"
      onClick={() => router.push(`/${profileData.username}/${path}`)}
      disabled={isPrivateLocked}
      className={`inline-flex min-h-[44px] items-center gap-1 text-[15px] ${focusRing} ${
        isPrivateLocked ? "cursor-default opacity-80" : "hover:opacity-80"
      }`}
    >
      <strong className="font-semibold tabular-nums text-[#f0f9ff]">
        {(count || 0).toLocaleString("en-US")}
      </strong>
      <span className="text-stone-400">{label}</span>
    </button>
  );

  const followLabel = actionLoading
    ? "..."
    : profileData.isFollowing
      ? "Following"
      : "Follow";

  const showBio = !isPrivateLocked && Boolean(profileData.bio);
  // Values saved before server validation existed are never linked unless safe.
  const websiteHref = parseWebsite(profileData.website).value;
  const showWebsite = !isPrivateLocked && Boolean(websiteHref);
  const showSocial =
    !isPrivateLocked &&
    Boolean(profileData.instagram || profileData.twitter || profileData.rym);

  return (
    <div className={`animate-in fade-in text-center duration-500 motion-reduce:animate-none ${split ? "lg:text-left" : ""}`}>
      <div className={split ? "lg:flex lg:items-center lg:gap-6" : ""}>
      <div className={`relative mx-auto h-24 w-24 shrink-0 overflow-hidden rounded-full bg-[#1f2b3a] ring-2 ring-[#7cc7e8]/40 md:h-28 md:w-28 ${split ? "lg:mx-0" : ""}`}>
        {profileData.avatar_url ? (
          <Image
            src={profileData.avatar_url}
            alt={`Avatar of ${profileData.username}`}
            width={224}
            height={224}
            className="h-full w-full object-cover"
            priority
            sizes="112px"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-[#7cc7e8]">
            {profileData.username?.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      <div className="min-w-0">
      <h1 className={`mx-auto mt-4 line-clamp-2 max-w-full break-words text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px] ${split ? "lg:mx-0 lg:mt-0" : ""}`}>
        {displayName}
      </h1>

      <div className={`mt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 ${split ? "lg:justify-start" : ""}`}>
        <span className="max-w-full truncate text-[15px] text-stone-400">
          @{profileData.username}
        </span>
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

      <div className={`mt-0.5 flex items-center justify-center gap-3 ${split ? "lg:justify-start" : ""}`}>
        {followLink("followers", profileData.followers, "Followers")}
        <span aria-hidden="true" className="text-stone-600">·</span>
        {followLink("following", profileData.following, "Following")}
      </div>
      </div>
      </div>

      {showBio && (
        <p className={`mx-auto mt-2 max-w-[440px] whitespace-pre-line break-words text-[15px] leading-relaxed text-stone-300 ${split ? "lg:mx-0" : ""}`}>
          {profileData.bio}
        </p>
      )}

      {(showWebsite || showSocial) && (
        <div className={`mt-1 flex flex-wrap items-center justify-center gap-x-1 ${split ? "lg:-ml-2.5 lg:justify-start" : ""}`}>
          {showWebsite && (
            <a
              href={websiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-[44px] max-w-full items-center rounded-lg px-2.5 text-sm font-medium text-[#7cc7e8] hover:underline ${focusRing}`}
            >
              <span className="truncate">
                {profileData.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              </span>
            </a>
          )}
          {showSocial && <ProfileSocialLinks profile={profileData} />}
        </div>
      )}

      {/* Actions: two equal buttons and the gear on phones; compact and centered on wide screens. */}
      <div className={`mx-auto mt-4 flex w-full max-w-sm items-center gap-2 md:w-auto md:max-w-none md:justify-center ${split ? "lg:justify-start" : ""}`}>
        {isOwner && (
          <button
            type="button"
            onClick={onEditProfile}
            className={`${secondaryButton} ${focusRing} flex-1 md:flex-none`}
          >
            Edit Profile
          </button>
        )}
        {!isOwner && (
          <button
            type="button"
            onClick={onFollowToggle}
            disabled={actionLoading}
            className={`${
              profileData.isFollowing ? secondaryButton : primaryButton
            } ${focusRing} flex-1 disabled:opacity-60 md:flex-none`}
          >
            {followLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onShare}
          className={`${secondaryButton} ${focusRing} flex-1 md:flex-none ${
            shareCopied ? "!text-[#7cc7e8]" : ""
          }`}
        >
          {shareCopied ? "Copied!" : "Share"}
        </button>
        {isOwner && (
          <Link
            href="/settings/profile"
            aria-label="Settings"
            title="Settings"
            className={`${iconButton} ${focusRing}`}
          >
            <GearIcon />
          </Link>
        )}
        <span className="sr-only" aria-live="polite">
          {shareCopied ? "Link copied" : ""}
        </span>
      </div>
    </div>
  );
}
