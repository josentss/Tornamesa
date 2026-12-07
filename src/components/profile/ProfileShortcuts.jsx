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

// Accesses to the tops and to Compare (Compare only makes sense on your own profile).
export default function ProfileShortcuts({ username, isOwner, className = "" }) {
  if (!username) return null;
  const base = `/${encodeURIComponent(username)}`;
  const items = [
    ["monthly", "Monthly Top", `${base}/monthly-top`],
    ["yearly", "Yearly Top", `${base}/yearly-top`],
    ...(isOwner ? [["compare", "Compare", "/compare"]] : []),
  ];

  return (
    <nav
      aria-label="Tops"
      className={`grid gap-1 ${items.length === 3 ? "grid-cols-3" : "grid-cols-2"} ${className}`}
    >
      {items.map(([id, label, href]) => (
        <Link
          key={id}
          href={href}
          className="flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[#f0f9ff] transition-colors hover:bg-[#1f2b3a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] md:min-h-[56px] md:flex-row md:gap-2.5 md:text-sm"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 text-[#7cc7e8]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {ICONS[id]}
          </svg>
          <span className="truncate">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
