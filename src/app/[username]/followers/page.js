"use client";

import FollowListClient from "@/components/profile/FollowListClient";

export default async function FollowersPage({ params }) {
  return (
    <FollowListClient
      username={(await params).username}
      initialTab="followers"
    />
  );
}
