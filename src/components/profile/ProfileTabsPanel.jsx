"use client";

import Image from "next/image";
import Link from "next/link";
import { cloneElement } from "react";
import { useRouter } from "next/navigation";
import ActivityFeed from "@/components/profile/ActivityFeed";
import MonthlyTopWidget from "@/components/profile/MonthlyTopWidget";
import ProfileFigures from "@/components/profile/ProfileFigures";
import ProfileShortcuts from "@/components/profile/ProfileShortcuts";
import RatingChart from "@/components/profile/RatingChart";
import ReviewsList from "@/components/profile/ReviewsList";
import Segmented from "@/components/Segmented";
import { panel, primaryButton, secondaryButton } from "@/components/ui";

const moreLink =
  "inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]";
// Panels of the page share one border, the same one the Yearly Top uses.
const framed = `${panel} border border-[#2a3645]`;

export default function ProfileTabsPanel({
  header,
  profileStats,
  profileData,
  stats,
  recentReviews,
  userLists,
  tabs,
  activeTab,
  setActiveTab,
  canShowActivity,
  canShowDiaryLink,
  hasDiaryContent,
  diaryBase,
  isOwner,
  showNewList,
  setShowNewList,
  newListName,
  setNewListName,
  creatingList,
  onCreateList,
}) {
  const router = useRouter();
  const ratingChart = (
    <RatingChart
      distribution={stats?.ratingDistribution || {}}
      username={profileData.username}
    />
  );
  const favorites = profileData.favorite_albums?.slice(0, 3) || [];
  // Wide screens split the hero in two (identity | favorites) only when there are favorites to show;
  // without them the hero stays centered, as on phones.
  const split = favorites.length > 0;

  return (
    <>
      <section className="max-w-5xl mx-auto w-full px-5 md:px-6 pt-6 md:pt-10 flex-1 pb-10 md:pb-14">
        {/* 1. The hero. Phones and tablets: one centered column (header, figures, tops, favorites).
            Wide screens: identity and figures on the left, favorites on the right. */}
        <div
          className={
            split
              ? "lg:grid lg:grid-cols-[minmax(0,1fr)_560px] lg:items-center lg:gap-x-10 lg:gap-y-6"
              : ""
          }
        >
          <div className="lg:col-start-1 lg:row-start-1">
            {cloneElement(header, { split })}
          </div>

          <ProfileFigures
            stats={profileStats}
            split={split}
            className={`mx-auto mt-6 max-w-[520px] border-y border-[#2a3645] ${
              split
                ? "lg:col-start-1 lg:row-start-2 lg:mx-0 lg:mt-0 lg:max-w-none lg:grid-cols-[repeat(3,auto)] lg:justify-start lg:border-b-0 lg:pt-5"
                : ""
            }`}
          />

          {/* Phones: the tops sit under the figures. Wide screens have them in the Monthly Top panel. */}
          <ProfileShortcuts
            username={profileData.username}
            isOwner={isOwner}
            show={["monthly", "yearly"]}
            className="mt-1 justify-center md:hidden"
          />

        {/* 2. Favorites: three covers in a centered row, never wider than 568px. */}
        {favorites.length > 0 && (
          <div className="mt-8 md:mt-10 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
            <h2 className="mb-3 text-center text-base font-bold text-[#f0f9ff] lg:text-left">
              Favorite Albums
            </h2>
            <div className="mx-auto grid max-w-[568px] grid-cols-3 gap-4 md:gap-5 lg:mx-0 lg:max-w-none">
              {favorites.map((fav, idx) => (
                <Link
                  key={idx}
                  href={`/album/${fav.id}`}
                  className="block group min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7cc7e8] rounded-lg"
                >
                  <div className="relative mb-2 aspect-square overflow-hidden rounded-lg bg-[#1f2b3a] transition-shadow duration-300 ease-out after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-1 after:ring-inset after:ring-white/10 after:content-[''] group-hover:shadow-md group-hover:shadow-black/25 group-hover:after:ring-[#7cc7e8]/60">
                    {fav.coverUrl && (
                      <Image
                        src={fav.coverUrl}
                        alt=""
                        width={352}
                        height={352}
                        className="object-cover w-full h-full"
                        sizes="(max-width: 767px) 30vw, 176px"
                      />
                    )}
                  </div>
                  <p className="text-sm md:text-[15px] font-semibold truncate group-hover:text-[#7cc7e8]">
                    {fav.title}
                  </p>
                  <p className="text-[13px] text-stone-400 truncate">
                    {fav.artist}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
        </div>

        {/* 3. The body: tabs on the left, the summary on the right (wide screens). */}
        <div className="mt-10 flex flex-col gap-8 md:mt-12 lg:flex-row lg:gap-8">
          <div className="flex-1 min-w-0">
            <Segmented
              label="Profile sections"
              items={tabs}
              value={activeTab}
              onChange={setActiveTab}
              className="mb-4 w-full"
            />
            <div
              role="tabpanel"
              aria-label={tabs.find((t) => t.id === activeTab)?.label}
            >
            {activeTab === "activity" && canShowActivity && (
              <div>
                <ActivityFeed activities={stats?.recentActivity || []} />
                <div className="flex flex-wrap items-center justify-between gap-x-5">
                  {canShowDiaryLink && hasDiaryContent ? (
                    <button
                      type="button"
                      onClick={() => router.push(diaryBase)}
                      className={moreLink}
                    >
                      View full diary
                    </button>
                  ) : (
                    <span />
                  )}
                  <ProfileShortcuts
                    username={profileData.username}
                    isOwner={isOwner}
                    show={["compare"]}
                  />
                </div>
              </div>
            )}

            {activeTab === "activity" && !canShowActivity && (
              <p className="text-sm text-stone-400 py-8 text-center">
                Recent activity is hidden.
              </p>
            )}

            {activeTab === "reviews" && (
              <div>
                <ReviewsList
                  reviews={recentReviews}
                  emptyMessage="Reviews written by this user will appear here."
                  username={profileData.username}
                />
                {recentReviews.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/${profileData.username}/reviews`)
                    }
                    className={moreLink}
                  >
                    View all reviews
                  </button>
                )}
                {/* On phones the rating chart lives here; wide screens have the side column. */}
                <div className={`${framed} md:hidden mt-6 p-4`}>
                  <h3 className="text-base font-bold text-[#f0f9ff] mb-3">Ratings</h3>
                  <div className="overflow-x-auto">{ratingChart}</div>
                </div>
              </div>
            )}

                {activeTab === "lists" && (
                  <div className="space-y-4">
                    {isOwner && (
                      <div className="mb-2">
                        {showNewList ? (
                          <form
                            onSubmit={onCreateList}
                            className="flex flex-col sm:flex-row gap-2"
                          >
                            <input
                              value={newListName}
                              onChange={(e) => setNewListName(e.target.value)}
                              placeholder="New list name"
                              className="flex-1 min-w-0 min-h-[44px] bg-[#0a121c] border border-[#2a3645] rounded-[10px] px-4 text-white focus:outline-none focus:border-[#7cc7e8]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="submit"
                                disabled={
                                  creatingList || !newListName.trim()
                                }
                                className={`${primaryButton} disabled:opacity-50`}
                              >
                                {creatingList ? "..." : "Create"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowNewList(false);
                                  setNewListName("");
                                }}
                                className={`${secondaryButton} !bg-transparent !text-stone-400`}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowNewList(true)}
                            className={`${secondaryButton} !text-[#7cc7e8]`}
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              className="w-4 h-4"
                              aria-hidden
                            >
                              <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
                            </svg>
                            Create new list
                          </button>
                        )}
                      </div>
                    )}

                    {userLists.length > 0 ? (
                      <div className={`${framed} overflow-hidden divide-y divide-[#2a3645]`}>
                        {userLists.map((list) => (
                          <button
                            key={list.id}
                            type="button"
                            onClick={() => router.push(`/list/${list.id}`)}
                            className="text-left w-full min-h-[68px] px-4 py-3 hover:bg-[#1f2b3a] transition-colors group flex items-center gap-3 overflow-hidden"
                          >
                            <div className="flex-1 min-w-0">
                              <h4 className="text-base font-semibold text-[#f0f9ff] group-hover:text-[#7cc7e8] transition-colors truncate">
                                {list.name}
                              </h4>
                              {list.description && (
                                <p className="text-[13px] text-stone-400 mt-0.5 line-clamp-2">
                                  {list.description}
                                </p>
                              )}
                              <p className="text-[13px] text-stone-400 mt-1">
                                {list.count} album
                                {list.count !== 1 ? "s" : ""}
                              </p>
                            </div>
                            {list.previewCovers?.length > 0 && (
                              <div className="relative flex-shrink-0 w-[72px] h-12">
                                {list.previewCovers
                                  .slice(0, 3)
                                  .map((cover, i) => (
                                    <div
                                      key={i}
                                      className="absolute top-0 w-12 h-12 rounded-[10px] overflow-hidden border border-[#131e2c] shadow-md bg-[#1f2b3a]"
                                      style={{
                                        right: `${i * 10}px`,
                                        zIndex: 3 - i,
                                        opacity: 1 - i * 0.15,
                                      }}
                                    >
                                      <Image
                                        src={cover}
                                        alt=""
                                        width={48}
                                        height={48}
                                        className="object-cover w-full h-full"
                                        sizes="48px"
                                      />
                                    </div>
                                  ))}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-10 text-center">
                        <p className="text-[#f0f9ff] text-base font-semibold">
                          No lists yet
                        </p>
                        <p className="text-stone-400 text-sm mt-1">
                          Lists created by this user will appear here.
                        </p>
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>

          <div className="hidden md:block w-full lg:w-[320px] space-y-4 flex-shrink-0">
            <div className={`${framed} p-4`}>
              <h3 className="text-base font-bold text-[#f0f9ff] mb-3">
                Monthly Top
              </h3>
              <MonthlyTopWidget
                albums={stats?.monthlyTop || []}
                username={profileData.username}
              />
            </div>
            <div className={`${framed} p-4`}>
              <h3 className="text-base font-bold text-[#f0f9ff] mb-3">Ratings</h3>
              <div className="overflow-x-auto">{ratingChart}</div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
