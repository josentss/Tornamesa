"use client";

import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { RESERVED_USERNAMES } from "@/lib/validators";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ErrorMessage, SuccessMessage } from "@/components/shared";
import { createClient } from "@/lib/supabase/client";
import {
  IconInstagram,
  IconX,
  IconRym,
} from "@/components/icons/SocialIcons";

const PRONOUNS = [
  "He/him",
  "She/her",
  "They/them",
  "He/they",
  "She/they",
  "Xe/xyr",
  "Ze/hir",
  "It/its",
  "Any pronouns",
  "Prefer not to say",
];

const USERNAME_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

const inputClass =
  "w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-2.5 text-sm text-white placeholder:text-stone-400 focus:outline-none focus:border-[#7cc7e8] transition-colors disabled:opacity-50";
const labelClass =
  "block text-xs text-stone-400 uppercase tracking-wider font-semibold mb-1.5";
const sectionClass =
  "bg-[#131e2c]/90 border border-[#2a3645] rounded-2xl p-5 sm:p-6 space-y-4";

export default function ProfileSettingsPage() {
  const { user, applyProfile, refreshUser } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [pronouns, setPronouns] = useState("");
  const [website, setWebsite] = useState("");
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");
  const [twitter, setTwitter] = useState("");
  const [rym, setRym] = useState("");
  const [favoriteAlbums, setFavoriteAlbums] = useState([null, null, null]);
  const [usernameChangedAt, setUsernameChangedAt] = useState(null);
  const [dragFrom, setDragFrom] = useState(null);

  const [activeSlot, setActiveSlot] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const canChangeUsername = useMemo(() => {
    if (!usernameChangedAt) return true;
    return (
      Date.now() - new Date(usernameChangedAt).getTime() >= USERNAME_COOLDOWN_MS
    );
  }, [usernameChangedAt]);

  const nextUsernameDate = useMemo(() => {
    if (!usernameChangedAt) return null;
    return new Date(
      new Date(usernameChangedAt).getTime() + USERNAME_COOLDOWN_MS
    );
  }, [usernameChangedAt]);

  useEffect(() => {
    if (!user?.id) return;

    let cancelled = false;

    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await api.getUserProfile(user.id);
        if (cancelled || !data) return;

        setUsername(data.username || "");
        setFullName(data.full_name || "");
        setAvatarUrl(data.avatar_url || "");
        setPronouns(data.pronouns || "");
        setWebsite(data.website || "");
        setBio(data.bio || "");
        setInstagram(data.instagram || "");
        setTwitter(data.twitter || "");
        setRym(data.rym || "");
        setUsernameChangedAt(data.username_changed_at || null);

        const slots = [null, null, null];
        if (Array.isArray(data.favorite_albums)) {
          data.favorite_albums.slice(0, 3).forEach((item, i) => {
            slots[i] = item;
          });
        }
        setFavoriteAlbums(slots);
      } catch (err) {
        console.error("Load profile:", err);
        if (!cancelled) setError("Could not load profile data.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Image must be 2MB or smaller.");
      return;
    }
    setUploadingImage(true);
    setError("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "tornamesa_avatars");
    try {
      const res = await fetch(
        "https://api.cloudinary.com/v1_1/ctgcewhd/image/upload",
        { method: "POST", body: formData }
      );
      const data = await res.json();
      if (data.secure_url) setAvatarUrl(data.secure_url);
      else setError("Could not upload the image.");
    } catch {
      setError("Network error while uploading.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleBioChange = (e) => {
    const text = e.target.value;
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 50 || text.length < bio.length) setBio(text);
  };

  const handleSearchAlbum = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      setSearchResults((await api.searchAlbums(searchQuery)) || []);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  const selectFavoriteAlbum = (album) => {
    if (activeSlot === null) return;
    const updated = [...favoriteAlbums];
    updated[activeSlot] = {
      id: album.id,
      title: album.title,
      artist: album.artist,
      coverUrl: album.coverUrl,
    };
    setFavoriteAlbums(updated);
    setActiveSlot(null);
    setSearchQuery("");
    setSearchResults([]);
  };

  const removeFavoriteAlbum = (e, index) => {
    e.stopPropagation();
    const updated = [...favoriteAlbums];
    updated[index] = null;
    setFavoriteAlbums(updated);
  };

  const onDragStart = (index) => (e) => {
    if (!favoriteAlbums[index]) {
      e.preventDefault();
      return;
    }
    setDragFrom(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const onDragOver = () => (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const onDrop = (toIndex) => (e) => {
    e.preventDefault();
    const from = dragFrom ?? Number(e.dataTransfer.getData("text/plain"));
    setDragFrom(null);
    if (Number.isNaN(from) || from === toIndex) return;

    setFavoriteAlbums((prev) => {
      const next = [...prev];
      const tmp = next[from];
      next[from] = next[toIndex];
      next[toIndex] = tmp;
      return next;
    });
  };

  const onDragEnd = () => setDragFrom(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) {
      setError("Username is required.");
      return;
    }
    if (!/^[a-z0-9_-]{3,20}$/.test(cleanUser)) {
      setError(
        "Username must be 3–20 characters (letters, numbers, _ or -)."
      );
      return;
    }
    if (RESERVED_USERNAMES.includes(cleanUser) && cleanUser !== user.username?.toLowerCase()) {
      setError("This username is reserved.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateUserProfile(user.id, {
        username: cleanUser,
        full_name: fullName,
        avatar_url: avatarUrl,
        pronouns,
        website,
        bio,
        instagram,
        twitter,
        rym,
        favorite_albums: favoriteAlbums.filter(Boolean),
      });

      const saved = res?.data || {
        username: cleanUser,
        full_name: fullName,
        avatar_url: avatarUrl,
        pronouns,
        website,
        bio,
        instagram,
        twitter,
        rym,
        favorite_albums: favoriteAlbums.filter(Boolean),
        username_changed_at: usernameChangedAt,
      };

      applyProfile(saved);

      try {
        await createClient().auth.updateUser({
          data: { username: saved.username || cleanUser },
        });
      } catch {
      }

      try {
        await refreshUser();
      } catch {
      }

      setUsername(saved.username || cleanUser);
      setFullName(saved.full_name || "");
      setAvatarUrl(saved.avatar_url || "");
      setPronouns(saved.pronouns || "");
      setWebsite(saved.website || "");
      setBio(saved.bio || "");
      setInstagram(saved.instagram || "");
      setTwitter(saved.twitter || "");
      setRym(saved.rym || "");
      setUsernameChangedAt(saved.username_changed_at || null);

      const slots = [null, null, null];
      if (Array.isArray(saved.favorite_albums)) {
        saved.favorite_albums.slice(0, 3).forEach((item, i) => {
          slots[i] = item;
        });
      }
      setFavoriteAlbums(slots);
      setIsEditingUsername(false);

      setSuccess("Profile updated successfully.");
      setSaving(false);

      const next = (saved.username || cleanUser).toLowerCase();
      setTimeout(() => {
        router.push(`/${next}`);
        router.refresh();
      }, 400);
    } catch (err) {
      console.error(err);
      setError(err.message || "Could not save changes.");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 bg-[#131e2c] rounded-2xl border border-[#2a3645]" />
        <div className="h-40 bg-[#131e2c] rounded-2xl border border-[#2a3645]" />
      </div>
    );
  }

  const wordCount = bio.trim()
    ? bio.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <>
      {error && (
        <div className="mb-4">
          <ErrorMessage message={error} onDismiss={() => setError("")} />
        </div>
      )}
      {success && (
        <div className="mb-4">
          <SuccessMessage message={success} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5 pb-24 sm:pb-0">
        {/* profile - foto y datos */}
        <section className={sectionClass}>
          <h2 className="text-sm font-semibold text-white">Profile</h2>

          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="flex items-center gap-4 sm:flex-col sm:items-center sm:w-[7.5rem] shrink-0">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[#2a3645] bg-[#1f2b3a] flex items-center justify-center font-bold text-lg relative">
                {avatarUrl ? (
                  <Image
                    src={avatarUrl}
                    alt="Avatar"
                    width={80}
                    height={80}
                    sizes="96px"
                    className="object-cover w-full h-full"
                  />
                ) : (
                  <span className="text-stone-400">
                    {(username || "?").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <label className="cursor-pointer">
                <span className="text-xs font-semibold px-3 py-2 rounded-lg border border-[#2a3645] bg-[#1f2b3a] hover:bg-[#2a3645] text-white transition-colors inline-block">
                  {uploadingImage ? "Uploading..." : "Change photo"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleImageFile}
                  disabled={saving || uploadingImage}
                />
              </label>
              <p className="text-xs text-stone-400 sm:text-center">
                JPG/PNG · Max 2MB
              </p>
            </div>

            <div className="flex-1 space-y-4 min-w-0">
              <div>
                <label className={labelClass}>Username</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={
                      !isEditingUsername ||
                      saving ||
                      uploadingImage ||
                      !canChangeUsername
                    }
                    className={inputClass}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (canChangeUsername)
                        setIsEditingUsername((v) => !v);
                    }}
                    disabled={saving || uploadingImage || !canChangeUsername}
                    className="text-xs font-semibold px-3 py-2 rounded-lg border border-[#2a3645] text-stone-300 hover:text-white shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={
                      !canChangeUsername && nextUsernameDate
                        ? `Available ${nextUsernameDate.toLocaleDateString()}`
                        : undefined
                    }
                  >
                    {isEditingUsername ? "Lock" : "Edit"}
                  </button>
                </div>
                {!canChangeUsername && nextUsernameDate && (
                  <p className="text-xs text-stone-400 mt-1.5">
                    Username can be changed again on{" "}
                    {nextUsernameDate.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                    .
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass}>Display name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={saving || uploadingImage}
                  className={inputClass}
                  placeholder="Your name"
                />
              </div>
              <div>
                <label className={labelClass}>Pronouns</label>
                <select
                  value={pronouns}
                  onChange={(e) => setPronouns(e.target.value)}
                  disabled={saving || uploadingImage}
                  className={inputClass}
                >
                  <option value="">—</option>
                  {PRONOUNS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* info about */}
        <section className={sectionClass}>
          <h2 className="text-sm font-semibold text-white">About</h2>
          <div>
            <label className={labelClass}>Bio</label>
            <textarea
              value={bio}
              onChange={handleBioChange}
              rows={3}
              disabled={saving || uploadingImage}
              className={inputClass + " resize-none"}
              placeholder="A few words about your taste in music..."
            />
            <p className="text-xs text-stone-400 mt-1 text-right">
              {wordCount} / 50 words
            </p>
          </div>
          <div>
            <label className={labelClass}>Website</label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              disabled={saving || uploadingImage}
              className={inputClass}
              placeholder="https://..."
            />
          </div>
        </section>

        {/* redes sociales */}
        <section className={sectionClass}>
          <h2 className="text-sm font-semibold text-white">Social links</h2>
          <p className="text-xs text-stone-400 -mt-2">
            Shown as icons on your profile. Username or full URL.
          </p>
          <div className="space-y-3">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none">
                <IconInstagram className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                disabled={saving || uploadingImage}
                className={inputClass + " pl-10"}
                placeholder="Instagram"
                autoComplete="off"
              />
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none">
                <IconX className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={twitter}
                onChange={(e) => setTwitter(e.target.value)}
                disabled={saving || uploadingImage}
                className={inputClass + " pl-10"}
                placeholder="X (Twitter)"
                autoComplete="off"
              />
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none">
                <IconRym className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={rym}
                onChange={(e) => setRym(e.target.value)}
                disabled={saving || uploadingImage}
                className={inputClass + " pl-10"}
                placeholder="Rate Your Music"
                autoComplete="off"
              />
            </div>
          </div>
        </section>

        {/* favorite albums */}
        <section className={sectionClass}>
          <h2 className="text-sm font-semibold text-white">Favorite albums</h2>
          <p className="text-xs text-stone-400 -mt-2">
            Up to 3 · Tap empty slot to add · Drag to reorder
          </p>
          <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-sm">
            {favoriteAlbums.map((album, idx) => (
              <div
                key={album?.id ? `${album.id}-${idx}` : `empty-${idx}`}
                draggable={!!album}
                onDragStart={onDragStart(idx)}
                onDragOver={onDragOver(idx)}
                onDrop={onDrop(idx)}
                onDragEnd={onDragEnd}
                onClick={() =>
                  !album && !saving && !uploadingImage && setActiveSlot(idx)
                }
                className={`relative group aspect-square bg-[#0a121c] border border-[#2a3645] rounded-xl flex items-center justify-center overflow-hidden ${
                  !album
                    ? "cursor-pointer hover:border-[#7cc7e8]/50"
                    : "cursor-grab active:cursor-grabbing"
                } ${
                  dragFrom === idx
                    ? "opacity-50 ring-2 ring-[#7cc7e8]/40"
                    : ""
                }`}
              >
                {album ? (
                  <>
                    <Image
                      src={album.coverUrl}
                      alt={album.title || ""}
                      width={200}
                      height={200}
                      sizes="80px"
                      className="w-full h-full object-cover pointer-events-none"
                      draggable={false}
                    />
                    <button
                      type="button"
                      onClick={(e) => removeFavoriteAlbum(e, idx)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white text-xs flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100"
                      aria-label="Remove"
                    >
                      ×
                    </button>
                    <span className="absolute bottom-1 left-1 text-xs font-bold text-white/80 bg-black/50 px-1.5 py-0.5 rounded">
                      {idx + 1}
                    </span>
                  </>
                ) : (
                  <span className="text-2xl text-stone-600">+</span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* save */}
        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] md:bottom-0 inset-x-0 sm:static z-20 border-t border-[#2a3645] sm:border-0 bg-[#0a0f16]/95 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none px-4 py-3 sm:px-0 sm:pt-1">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="bg-[#7cc7e8] text-[#0a121c] font-semibold text-sm px-5 py-2.5 rounded-lg hover:bg-[#a5d8f0] transition-colors disabled:opacity-50 flex-1 sm:flex-none"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              disabled={saving || uploadingImage}
              className="text-stone-400 hover:text-white px-3 py-2.5 text-sm rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      </form>

      {activeSlot !== null && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#131e2c] border border-[#2a3645] p-5 rounded-2xl w-full max-w-md">
            <h3 className="font-semibold mb-4">Select favorite album</h3>
            <form onSubmit={handleSearchAlbum} className="flex gap-2 mb-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Album or artist..."
                className={inputClass}
                autoFocus
              />
              <button
                type="submit"
                className="bg-[#7cc7e8] text-[#0a121c] px-3 py-2 text-xs font-semibold rounded-lg shrink-0"
              >
                {searching ? "..." : "Search"}
              </button>
            </form>
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectFavoriteAlbum(item)}
                  className="w-full flex items-center gap-3 p-2 bg-[#0a121c] hover:bg-[#1f2b3a] rounded-lg text-left"
                >
                  {item.coverUrl && (
                    <Image
                      src={item.coverUrl}
                      alt={item.title}
                      width={40}
                      height={40}
                      sizes="40px"
                      className="w-10 h-10 object-cover rounded"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-stone-400 truncate">
                      {item.artist}
                    </p>
                  </div>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setActiveSlot(null)}
              className="mt-4 w-full text-xs text-stone-400 hover:text-white py-2"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
