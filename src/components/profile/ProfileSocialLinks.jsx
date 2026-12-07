"use client";

import {
  IconInstagram,
  IconX,
  IconRym,
  socialHref,
} from "@/components/icons/SocialIcons";

export default function ProfileSocialLinks({ profile, className = "" }) {
  if (!profile) return null;

  const items = [
    profile.instagram && {
      key: "instagram",
      href: socialHref("instagram", profile.instagram),
      label: "Instagram",
      Icon: IconInstagram,
    },
    profile.twitter && {
      key: "twitter",
      href: socialHref("twitter", profile.twitter),
      label: "X",
      Icon: IconX,
    },
    profile.rym && {
      key: "rym",
      href: socialHref("rym", profile.rym),
      label: "Rate Your Music",
      Icon: IconRym,
    },
  ].filter(Boolean);

  if (!items.length) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {items.map(({ key, href, label, Icon }) => (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={label}
          aria-label={label}
          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-stone-400 transition-colors hover:bg-[#1f2b3a] hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]"
        >
          <Icon className="h-5 w-5" />
        </a>
      ))}
    </div>
  );
}
