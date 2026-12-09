"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { Header, Footer } from "@/components/shared";
import { ProfileSkeleton } from "@/components/Skeletons";
import StatusScreen, { primaryAction, secondaryAction } from "@/components/StatusScreen";
import Image from "next/image";
import Link from "next/link";
import ProfileHeaderCard from "@/components/profile/ProfileHeaderCard";
import ProfileTabsPanel from "@/components/profile/ProfileTabsPanel";
import Toast from "@/components/Toast";

export default function UserProfileClient({ params }) {
  const username = typeof params?.then === "function" ? null : params?.username;
  const [resolvedUsername, setResolvedUsername] = useState(username);
  const { user: currentUser } = useAuth();
  const router = useRouter();

  const [profileData, setProfileData] = useState(null);
  const [profileRestricted, setProfileRestricted] = useState(false);
  const [relationshipRevision, setRelationshipRevision] = useState(0);
  const [stats, setStats] = useState(null);
  const [recentReviews, setRecentReviews] = useState([]);
  const [userLists, setUserLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("activity");
  const [toast, setToast] = useState(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [showNewList, setShowNewList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [creatingList, setCreatingList] = useState(false);

  useEffect(() => {
    if (params && typeof params.then === "function") {
      params.then((p) => setResolvedUsername(p.username));
    } else if (params?.username) {
      setResolvedUsername(params.username);
    }
  }, [params]);

  useEffect(() => {
    if (!resolvedUsername) return;
    let cancelled = false;

    const loadProfile = async () => {
      try {
        setLoading(true);
        setError(null);

        const profileRes = await api.getPublicProfile(
          resolvedUsername,
          currentUser?.id
        );

        if (cancelled) return;

        setProfileData(profileRes.profile);
        setProfileRestricted(profileRes.restricted === true);

        if (profileRes.restricted) {
          setStats(null);
          setRecentReviews([]);
          setUserLists([]);
          return;
        }

        const [statsRes, reviewsRes] = await Promise.all([
          api.getProfileStats(resolvedUsername).catch(() => null),
          api
            .getUserReviews(resolvedUsername, 5, 0)
            .catch(() => ({ reviews: [] })),
        ]);

        if (cancelled) return;

        setStats(statsRes);
        setRecentReviews(reviewsRes.reviews || []);

        try {
          const listsRes = await api.getUserLists(profileRes.profile.id);
          if (!cancelled) setUserLists(listsRes.lists || []);
        } catch {
          if (!cancelled) setUserLists([]);
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Error loading profile:", err);
        setError({ status: err.status });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [resolvedUsername, currentUser?.id, relationshipRevision]);

  const isOwner =
    currentUser && profileData && currentUser.id === profileData.id;
  // The API determines whether the authenticated viewer has reciprocal access.
  const isPrivateLocked = profileRestricted;
  const canShowActivity = isOwner || (!isPrivateLocked && profileData?.show_activity !== false && profileData?.diary_public !== false);
  const canShowDiaryLink =
    isOwner ||
    (profileData?.diary_public !== false && !isPrivateLocked);

  const diaryBase = profileData
    ? isOwner
      ? "/diary"
      : `/${profileData.username}/diary`
    : "/diary";

  const toListenList = userLists.find((l) => l.isSystem);
  const toListenCount = toListenList?.count ?? 0;

  const hasDiaryContent =
    (stats?.recentActivity?.length || 0) > 0 ||
    (stats?.yearlyListens || 0) > 0;

  const profileStats = [
    {
      value: stats?.yearlyListens || 0,
      label: "This Year",
      go: canShowDiaryLink
        ? () => router.push(`${diaryBase}?period=year`)
        : null,
      showPrivateHint: !canShowDiaryLink,
    },
    {
      value: stats?.monthlyListens || 0,
      label: "This Month",
      go: canShowDiaryLink
        ? () => router.push(`${diaryBase}?period=month`)
        : null,
      showPrivateHint: !canShowDiaryLink,
    },
    {
      value: toListenCount,
      label: "To Listen",
      go: toListenList?.id
        ? () => router.push(`/list/${toListenList.id}`)
        : null,
      showPrivateHint: false,
    },
  ];

  useEffect(() => {
    if (!profileData) return;
    if (!canShowActivity && activeTab === "activity") {
      setActiveTab("reviews");
    }
  }, [profileData, canShowActivity, activeTab]);

  const handleFollowToggle = async () => {
    if (!currentUser) return router.push("/auth/login");
    setActionLoading(true);
    try {
      if (profileData.isFollowing) {
        await api.unfollowUser(currentUser.id, profileData.id);
        setProfileData((prev) => ({
          ...prev,
          isFollowing: false,
          followers: Math.max(0, (prev.followers || 0) - 1),
        }));
        setToast({
          message: `Unfollowed @${profileData.username}`,
          type: "success",
        });
      } else {
        await api.followUser(currentUser.id, profileData.id);
        setProfileData((prev) => ({
          ...prev,
          isFollowing: true,
          followers: (prev.followers || 0) + 1,
        }));
        setToast({
          message: `Now following @${profileData.username}`,
          type: "success",
        });
      }
      // Re-check reciprocal access immediately after following/unfollowing.
      setRelationshipRevision((revision) => revision + 1);
    } catch (err) {
      console.error(err);
      setToast({ message: "Something went wrong", type: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/${profileData.username}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setToast({ message: "Profile link copied!", type: "success" });
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setToast({ message: "Could not copy link", type: "error" });
    }
  };

  const handleCreateList = async (e) => {
    e.preventDefault();
    if (!currentUser || !isOwner || !newListName.trim()) return;
    setCreatingList(true);
    try {
      const res = await api.createList(currentUser.id, newListName.trim());
      setUserLists((prev) => [...prev, { ...res.list, previewCovers: [] }]);
      setNewListName("");
      setShowNewList(false);
      setToast({ message: "List created", type: "success" });
    } catch (err) {
      setToast({
        message: err.message || "Could not create list",
        type: "error",
      });
    } finally {
      setCreatingList(false);
    }
  };

  if (loading || !resolvedUsername) {
    return (
      <div className="flex flex-col min-h-screen bg-[#0a0f16]">
        <Header user={currentUser} />
        <ProfileSkeleton />
      </div>
    );
  }

  if (error || !profileData) {
    const missing = error?.status === 404;
    return (
      <div className="flex flex-col min-h-screen bg-[#0a0f16]">
        <Header user={currentUser} />
        <StatusScreen
          title={missing ? "Profile not found" : "This profile didn't load"}
          description={
            missing
              ? `There's no one called @${resolvedUsername} on Tornamesa. Check the spelling.`
              : "Check your connection and try again."
          }
        >
          {missing ? (
            <Link href="/discover" className={primaryAction}>Find people</Link>
          ) : (
            <button
              type="button"
              onClick={() => setRelationshipRevision((revision) => revision + 1)}
              className={primaryAction}
            >
              Try again
            </button>
          )}
          <Link href="/" className={secondaryAction}>Go home</Link>
        </StatusScreen>
        <Footer />
      </div>
    );
  }

  const tabs = [
    canShowActivity && { id: "activity", label: "Activity" },
    { id: "reviews", label: "Reviews" },
    { id: "lists", label: "Lists" },
  ].filter(Boolean);

  const displayName = profileData.full_name || profileData.username;

  // The header is passed into the tabs panel, which places the favorites and the two columns under it.
  const headerCard = (
    <ProfileHeaderCard
      profileData={profileData}
      profileStats={profileStats}
      displayName={displayName}
      isOwner={isOwner}
      isPrivateLocked={isPrivateLocked}
      actionLoading={actionLoading}
      shareCopied={shareCopied}
      onShare={handleShare}
      onFollowToggle={handleFollowToggle}
      onEditProfile={() => router.push("/settings/profile")}
    />
  );

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={currentUser} />

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {isPrivateLocked ? (
        <>
        <div className="max-w-5xl mx-auto w-full px-5 md:px-6 pt-3 md:pt-8">
          {headerCard}
        </div>
        <section className="max-w-5xl mx-auto w-full px-5 md:px-6 mt-8 pb-20">
          <div className="bg-[#131e2c] rounded-xl p-8 text-center">
            <p className="text-[#f0f9ff] text-base font-semibold">
              This profile is private
            </p>
            <p className="text-stone-400 text-sm mt-2">
              Only the account owner and mutual followers can see this content.
            </p>
          </div>
        </section>
        </>
      ) : (
        <>

        <ProfileTabsPanel
          header={headerCard}
          profileStats={profileStats}
          profileData={profileData}
          stats={stats}
          recentReviews={recentReviews}
          userLists={userLists}
          tabs={tabs}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          canShowActivity={canShowActivity}
          canShowDiaryLink={canShowDiaryLink}
          hasDiaryContent={hasDiaryContent}
          diaryBase={diaryBase}
          isOwner={!!isOwner}
          showNewList={showNewList}
          setShowNewList={setShowNewList}
          newListName={newListName}
          setNewListName={setNewListName}
          creatingList={creatingList}
          onCreateList={handleCreateList}
        />

</>
      )}

      <Footer />
    </div>
  );
}

