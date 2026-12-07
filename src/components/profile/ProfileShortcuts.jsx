import Link from "next/link";

const ICONS = {
  monthly: <path d="M5 20V10M12 20V4M19 20v-7" />,
  yearly: (
    <>
      <rect x="4" y="5" width="16" height="16" rx="3" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  compare: <path d="M4 8h15m0 0l-4-4m4 4l-4 4M20 16H5m0 0l4-4m-4 4l4 4" />,
};

// Quiet text links with an icon. On phones they sit where they make sense: the tops under the
// rating chart (Reviews) and Compare at the end of Activity. `show` picks which ones to render.
// Compare only makes sense on your own profile.
export default function ProfileShortcuts({ username, isOwner, show, className = "" }) {
  if (!username) return null;
  const base = `/${encodeURIComponent(username)}`;
  const items = [
    ["monthly", "Monthly top", `${base}/monthly-top`],
    ["yearly", "Yearly top", `${base}/yearly-top`],
    ...(isOwner ? [["compare", "Compare", "/compare"]] : []),
  ].filter(([id]) => !show || show.includes(id));
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Shortcuts"
      className={`flex flex-wrap items-center gap-x-5 ${className}`}
    >
      {items.map(([id, label, href]) => (
        <Link
          key={id}
          href={href}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#7cc7e8] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {ICONS[id]}
          </svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
