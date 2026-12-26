import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { getRequestUser } from '@/lib/apiAuth';
import { canView } from '@/lib/canView';
import { isMutualFollow } from '@/lib/visibilityAccess';
import { getFollowCounts } from '@/lib/followsVisibility';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const noStoreHeaders = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

export async function GET(request, { params }) {
  const { username } = await params;

  const authUser = await getRequestUser(request);
  const viewerId = authUser?.id || null;

  const supabase = createSupabaseServer();

  try {
    const { data: base, error: baseError } = await supabase
      .from('profiles')
      .select(
        'id, username, full_name, avatar_url, pronouns, country, website, bio, favorite_albums, created_at, instagram, twitter, rym'
      )
      .ilike('username', username)
      .maybeSingle();

    if (baseError || !base) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404, headers: noStoreHeaders }
      );
    }

    const { data: privacy, error: privacyError } = await supabase
      .from('profiles')
      .select('is_private, diary_public, show_activity')
      .eq('id', base.id)
      .maybeSingle();

    if (privacyError || !privacy) {
      return NextResponse.json(
        { error: 'Failed to load profile' },
        { status: 500, headers: noStoreHeaders }
      );
    }

    const mutualFollow = await isMutualFollow(supabase, authUser, { ...base, ...privacy });
    const viewOptions = { mutualFollow };
    const is_private = privacy?.is_private === true;
    const diary_public = privacy?.diary_public !== false;
    const show_activity = privacy?.show_activity !== false;

    // Counts include every relationship; private directory contents stay owner-only.
    const { followers, following } = await getFollowCounts(supabase, base.id);

    let isFollowing = false;
    if (viewerId && viewerId !== base.id) {
      const { data: followCheck } = await supabase
        .from('follows')
        .select('follower_id')
        .eq('follower_id', viewerId)
        .eq('following_id', base.id)
        .maybeSingle();
      if (followCheck) isFollowing = true;
    }

    // Private profile for non-owners: limited data, no socials
    if (!canView(authUser, { ...base, ...privacy }, 'profile', viewOptions)) {
      return NextResponse.json(
        {
          profile: {
            id: base.id,
            username: base.username,
            full_name: base.full_name,
            avatar_url: base.avatar_url,
            is_private: true,
            diary_public: false,
            show_activity: false,
            followers: followers || 0,
            following: following || 0,
            isFollowing,
            favorite_albums: [],
            bio: null,
            website: null,
            pronouns: null,
            instagram: null,
            twitter: null,
            rym: null,
          },
          listens: [],
          restricted: true,
        },
        { headers: noStoreHeaders }
      );
    }

    if (!canView(authUser, { ...base, ...privacy }, 'diary', viewOptions)) {
      return NextResponse.json({
        profile: { ...base, is_private, diary_public, show_activity, followers: followers || 0, following: following || 0, isFollowing },
        listens: [],
        restricted: false,
      }, { headers: noStoreHeaders });
    }

    // The public diary may be readable without publishing recent activity.
    if (!canView(authUser, { ...base, ...privacy }, 'feed', viewOptions)) {
      return NextResponse.json({
        profile: { ...base, is_private, diary_public, show_activity, followers: followers || 0, following: following || 0, isFollowing },
        listens: [],
        restricted: false,
      }, { headers: noStoreHeaders });
    }

    const { data: listensData, error: listensError } = await supabase
      .from('listens')
      .select(
        `
        id, created_at,
        albums (spotify_id, title, artist, cover_url)
      `
      )
      .eq('user_id', base.id)
      .order('created_at', { ascending: false });

    if (listensError) {
      return NextResponse.json(
        { error: 'Error loading history' },
        { status: 500, headers: noStoreHeaders }
      );
    }

    // Recent activity uses the same album-wide review rating as the diary.
    const ids = [...new Set((listensData || []).map((l) => l.albums?.spotify_id).filter(Boolean))];
    let reviewRatings = new Map();
    if (ids.length) {
      const { data: reviews, error: reviewsError } = await supabase
        .from('reviews')
        .select('album_id, rating, review_text')
        .eq('user_id', base.id)
        .in('album_id', ids);
      if (reviewsError) throw reviewsError;
      reviewRatings = new Map((reviews || []).map((r) => [r.album_id, r]));
    }

    const listens = (listensData || []).map((item) => {
      const albumId = item.albums?.spotify_id;
      const review = reviewRatings.get(albumId);
      return {
        id: item.id,
        rating: review?.rating ?? null,
        review: review?.review_text ?? null,
        created_at: item.created_at,
        album_id: albumId,
        album_title: item.albums?.title || 'Unknown Album',
        artist_name: item.albums?.artist || 'Unknown Artist',
        album_cover: item.albums?.cover_url || null,
      };
    });

    return NextResponse.json(
      {
        profile: {
          ...base,
          is_private,
          diary_public,
          show_activity,
          followers: followers || 0,
          following: following || 0,
          isFollowing,
        },
        listens,
        restricted: false,
      },
      { headers: noStoreHeaders }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers: noStoreHeaders }
    );
  }
}
