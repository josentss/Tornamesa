"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ActivityFeed from "@/components/profile/ActivityFeed";
import MonthlyTopWidget from "@/components/profile/MonthlyTopWidget";
import RatingChart from "@/components/profile/RatingChart";
import ReviewsList from "@/components/profile/ReviewsList";
import Segmented from "@/components/Segmented";
import { panel, primaryButton, secondaryButton } from "@/components/ui";

const moreLink =
  "inline-flex min-h-[44px] items-center text-sm font-semibold text-[#7cc7e8] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8]";

export default function ProfileTabsPanel({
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

  return (
    <>
      <section className="max-w-5xl mx-auto w-full px-5 md:px-6 mt-6 md:mt-8 flex-1 pb-8 md:pb-12">
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="flex-1 min-w-0">
            {/* Phones show the favorites above the tabs; wide screens move them to the side column. */}
            {profileData.favorite_albums?.length > 0 && (
              <div className="mb-6 md:hidden">
                <h2 className="text-xl font-bold tracking-tight text-[#f0f9ff] mb-3.5">
                  Favorite Albums
                </h2>
                <div className="grid grid-cols-3 gap-3 md:gap-4">
                  {profileData.favorite_albums.map((fav, idx) => (
                    <Link
                      key={idx}
                      href={`/album/${fav.id}`}
                      className="block group min-w-0"
                    >
                      <div className="aspect-square rounded-lg overflow-hidden mb-2 transition-all duration-300 ease-out group-hover:shadow-md group-hover:shadow-black/25 group-hover:ring-1 group-hover:ring-[#7cc7e8]/50">
                        {fav.coverUrl ? (
                          <Image
                            src={fav.coverUrl}
                            alt={fav.title || ""}
                            width={240}
                            height={240}
                            className="object-cover w-full h-full"
                            sizes="(max-width: 767px) 30vw, (max-width: 1023px) 230px, 210px"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#1f2b3a]" />
                        )}
                      </div>
                      <p className="text-sm font-semibold truncate group-hover:text-[#7cc7e8]">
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

            <Segmented
              label="Profile sections"
              items={tabs}
              value={activeTab}
              onChange={setActiveTab}
              className="mb-5 md:max-w-sm"
            />
            {activeTab === "activity" && canShowActivity && (
              <div>
                <ActivityFeed activities={stats?.recentActivity || []} />
                {canShowDiaryLink && hasDiaryContent && (
                  <button
                    type="button"
                    onClick={() => router.push(diaryBase)}
                    className={moreLink}
                  >
                    View full diary
                  </button>
                )}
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
                <div className={`${panel} md:hidden mt-6 p-4`}>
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
                      <div className={`${panel} overflow-hidden divide-y divide-[#2a3645]`}>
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

          <div className="hidden md:block w-full lg:w-[300px] space-y-4 flex-shrink-0">
            {profileData.favorite_albums?.length > 0 && (
              <div className={`${panel} p-4`}>
                <h3 className="text-base font-bold text-[#f0f9ff] mb-3">
                  Favorite Albums
                </h3>
                <ul className="space-y-3">
                  {profileData.favorite_albums.map((fav, idx) => (
                    <li key={idx}>
                      <Link
                        href={`/album/${fav.id}`}
                        className="group flex items-center gap-3"
                      >
                        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#1f2b3a]">
                          {fav.coverUrl && (
                            <Image
                              src={fav.coverUrl}
                              alt=""
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#f0f9ff] transition-colors group-hover:text-[#7cc7e8]">
                            {fav.title}
                          </p>
                          <p className="truncate text-[13px] text-stone-400">
                            {fav.artist}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className={`${panel} p-4`}>
              <h3 className="text-base font-bold text-[#f0f9ff] mb-3">
                Monthly Top
              </h3>
              <MonthlyTopWidget
                albums={stats?.monthlyTop || []}
                username={profileData.username}
              />
            </div>
            <div className={`${panel} p-4`}>
              <h3 className="text-base font-bold text-[#f0f9ff] mb-3">Ratings</h3>
              <div className="overflow-x-auto">{ratingChart}</div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
