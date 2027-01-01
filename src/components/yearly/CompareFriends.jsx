"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Face from "@/components/yearly/Face";
import ScrollRail from "@/components/ScrollRail";
import { api } from "@/lib/api";

// On your own year: the way into the comparisons.
export default function CompareFriends({ username, year }) {
  const [people, setPeople] = useState([]);

  useEffect(() => {
    let cancelled = false;
    api.getFollowing(username, null, 20)
      // Private profiles are left out: many would open a page with nothing to compare.
      .then((result) => { if (!cancelled) setPeople((result?.users || []).filter((user) => !user.is_private)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [username]);

  if (!people.length) return null;
  return (
    <section aria-label={`Compare your ${year}`} className="rounded-xl border border-[#2a3645] bg-[#131e2c] px-4 py-3">
      <h2 className="text-sm font-semibold text-white">Compare your {year}</h2>
      <p className="text-xs text-stone-400">Pick someone you follow: verdict, games and images to share.</p>
      <div className="mt-3">
      <ScrollRail fade="w-14 from-[#131e2c]" className="overflow-x-auto overscroll-x-contain pb-1 scrollbar-none">
      <ul className="flex w-max gap-3 p-0.5">
        {people.map((person) => <li key={person.id} className="w-16 shrink-0">
          <Link href={`/${encodeURIComponent(person.username)}/yearly-top?year=${year}`}
            className="group flex flex-col items-center gap-1 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]">
            <Face src={person.avatar_url} name={person.username} className="w-12" />
            <span className="w-full truncate text-center text-xs text-stone-300 group-hover:text-white">@{person.username}</span>
          </Link>
        </li>)}
      </ul>
      </ScrollRail>
      </div>
    </section>
  );
}
