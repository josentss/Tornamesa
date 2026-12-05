import Image from "next/image";
import Link from "next/link";

export default function MonthlyTopWidget({ albums, username }) {
  if (!albums || albums.length === 0) {
    return (
      <div className="text-center py-6">
        <p className="text-xs text-stone-400">No data this month</p>
        {username && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Link href={`/${encodeURIComponent(username)}/monthly-top`}
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline">
              View monthly top
            </Link>
            <Link href={`/${encodeURIComponent(username)}/yearly-top`}
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline">
              Yearly top
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {albums.map((album, i) => (
        <Link
          key={album.id || i}
          href={`/album/${album.id}`}
          className="flex min-h-[48px] items-center gap-3 hover:bg-white/5 rounded-[10px] p-1 -mx-1 transition-colors group"
        >
          <span className="text-sm font-bold text-[#7cc7e8] w-4">{i + 1}</span>
          <div className="w-10 h-10 rounded-[10px] overflow-hidden bg-[#1f2b3a] flex-shrink-0 border border-transparent transition-all duration-300 ease-out group-hover:border-[#7cc7e8]/40 group-hover:shadow-sm group-hover:shadow-black/20">
            {album.cover && (
              <Image
                src={album.cover}
                alt={album.title}
                width={40}
                height={40}
                sizes="40px"
                className="object-cover w-full h-full"
              />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors">
              {album.title}
            </p>
            <p className="text-[13px] text-stone-400">
              {album.count} play{album.count > 1 ? "s" : ""}
            </p>
          </div>
        </Link>
      ))}
      {username && (
        <div className="mt-1 flex flex-wrap gap-x-4">
          <Link href={`/${encodeURIComponent(username)}/monthly-top`}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline">
            View monthly top
          </Link>
          <Link href={`/${encodeURIComponent(username)}/yearly-top`}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline">
            Yearly top
          </Link>
        </div>
      )}
    </div>
  );
}

