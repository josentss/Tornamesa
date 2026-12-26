"use client";

import FollowListClient from "@/components/profile/FollowListClient";

export default async function FollowingPage({ params }) {
  return (
    <FollowListClient
      username={(await params).username}
      initialTab="following"
    />
  );
}
