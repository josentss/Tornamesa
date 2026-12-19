"use client";

import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import AlbumDialog from "./AlbumDialog";
import AlbumIcon from "./AlbumIcon";

export default function SaveToListModal({
  open,
  onClose,
  userId,
  albumId,
}) {
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!open || !userId || !albumId) return;
    let cancelled = false;
    setNotice(null);
    setLists([]);
    setShowCreate(false);
    setNewName("");

    const load = async () => {
      setLoading(true);
      try {
        const data = await api.getUserListsForAlbum(userId, albumId);
        if (!cancelled) setLists(data.lists || []);
      } catch (err) {
        console.error(err);
        if (!cancelled) setNotice({ message: "Could not load lists", type: "error" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, userId, albumId]);

  if (!open) return null;

  const toggleList = async (list) => {
    if (busyId || creating) return;
    setBusyId(list.id);
    try {
      if (list.containsAlbum) {
        await api.removeFromList(list.id, albumId, userId);
        setLists((prev) =>
          prev.map((l) =>
            l.id === list.id
              ? {
                  ...l,
                  containsAlbum: false,
                  count: Math.max(0, (l.count || 0) - 1),
                }
              : l
          )
        );
        setNotice({ message: `Removed from ${list.name}`, type: "success" });
      } else {
        await api.addToList(list.id, albumId, userId);
        setLists((prev) =>
          prev.map((l) =>
            l.id === list.id
              ? { ...l, containsAlbum: true, count: (l.count || 0) + 1 }
              : l
          )
        );
        setNotice({ message: `Saved to ${list.name}`, type: "success" });
      }
    } catch (err) {
      console.error(err);
      setNotice({ message: "Something went wrong", type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name || creating || busyId) return;
    setCreating(true);
    try {
      const res = await api.createList(userId, name);
      const list = res.list;
      await api.addToList(list.id, albumId, userId);
      setLists((prev) => [
        ...prev,
        {
          ...list,
          containsAlbum: true,
          count: 1,
          previewCovers: [],
        },
      ]);
      setNewName("");
      setShowCreate(false);
      setNotice({
        message: `Created "${name}" and saved album`,
        type: "success",
      });
    } catch (err) {
      console.error(err);
      setNotice({
        message: err.message || "Could not create list",
        type: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <AlbumDialog title="Save to list" onClose={onClose} busy={creating || Boolean(busyId)}>
      {loading ? (
        <p role="status" className="text-stone-400 text-sm text-center py-8">Loading...</p>
      ) : lists.length > 0 ? (
        <ul className="rounded-xl border border-[#2a3645] bg-[#0a121c] px-3 divide-y divide-[#2a3645]">
          {lists.map((list) => (
            <li key={list.id}>
              <button type="button" role="checkbox" aria-checked={Boolean(list.containsAlbum)}
                onClick={() => toggleList(list)} disabled={Boolean(busyId) || creating}
                className="w-full flex items-center gap-3 min-h-[52px] md:min-h-[64px] px-1 py-2 md:py-3 text-left hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-[#7cc7e8]">
                <span aria-hidden="true" className={`w-6 h-6 md:w-7 md:h-7 rounded-md border-2 flex items-center justify-center shrink-0 ${list.containsAlbum ? "bg-[#7cc7e8] border-[#7cc7e8] text-[#0a121c]" : "border-stone-400 text-transparent"}`}>
                  <AlbumIcon name="check" className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] md:text-base font-semibold leading-snug break-words [overflow-wrap:anywhere]">{list.name}</span>
                  <span className="text-[13px] md:text-sm text-stone-400">{list.count} album{list.count !== 1 ? "s" : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-stone-400 py-4">No lists yet</p>}

      {notice && <p role={notice.type === "error" ? "alert" : "status"} className={`mt-3 text-sm break-words ${notice.type === "error" ? "text-red-300" : "text-[#7cc7e8]"}`}>{notice.message}</p>}

      <div className="mt-3 md:mt-4">
        {showCreate ? (
          <form onSubmit={handleCreate} className="flex gap-2">
            <input autoFocus value={newName} onChange={(event) => setNewName(event.target.value)}
              placeholder="List name" aria-label="List name" className="flex-1 min-w-0 bg-[#0a121c] border border-[#2a3645] rounded-lg px-3 py-2 text-[#f0f9ff] focus:border-[#7cc7e8]" />
            <button type="submit" disabled={creating || Boolean(busyId) || !newName.trim()} className="min-h-[44px] px-4 rounded-lg bg-[#7cc7e8] text-[#0a121c] font-semibold">{creating ? "..." : "Add"}</button>
          </form>
        ) : (
          <button type="button" disabled={loading || Boolean(busyId)} onClick={() => setShowCreate(true)}
            className="w-full flex min-h-[44px] md:min-h-[50px] items-center justify-center gap-2 rounded-lg bg-[#1f2b3a] border border-[#2a3645] font-semibold text-sm md:text-base hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-[#7cc7e8]">
            <AlbumIcon name="plus" /> Create new list
          </button>
        )}
      </div>
    </AlbumDialog>
  );
}
