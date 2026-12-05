import Image from "next/image";
import Link from "next/link";

export default function ActivityFeed({ activities }) {
  if (!activities || activities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-[#1f2b3a] flex items-center justify-center mb-4">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-stone-400"
          >
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </svg>
        </div>
        <p className="text-[#f0f9ff] text-base font-semibold">No recent activity</p>
        <p className="text-stone-400 text-sm mt-1 max-w-[240px]">
          Albums you log will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[20px] bg-[#131e2c] overflow-hidden divide-y divide-[#2a3645]">
      {activities.map((act, idx) => (
        <Link
          key={idx}
          href={`/album/${act.album.id}`}
          className="flex min-h-[68px] items-center gap-3 px-3 py-2.5 hover:bg-[#1f2b3a] transition-colors group"
        >
          <div className="w-[52px] h-[52px] rounded-[10px] overflow-hidden bg-[#1f2b3a] flex-shrink-0">
            {act.album.cover && (
              <Image
                src={act.album.cover}
                alt={act.album.title}
                width={52}
                height={52}
                sizes="52px"
                className="object-cover w-full h-full"
              />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-base font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors">
              {act.album.title}
            </p>
            <p className="text-[13px] text-stone-400 truncate">{act.album.artist}</p>
          </div>
          {act.album.rating && (
            <span className="text-sm font-semibold text-yellow-400 flex-shrink-0">
              ★ {act.album.rating}
            </span>
          )}
          {act.count > 1 && (
            <span className="text-xs font-bold text-[#7cc7e8] flex-shrink-0">
              ×{act.count}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}
