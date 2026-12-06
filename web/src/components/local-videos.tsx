"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderOpen, LoaderCircle, Play, RefreshCw, Search } from "lucide-react";
import { localJson, openLocalVideo } from "@/lib/local-videos";
import type { LocalVideo } from "@/lib/local-video-types";

type Library = { folder: string; files: LocalVideo[]; truncated: boolean };
export function LocalVideos({ initialId }: { initialId?: string }) {
  const [library, setLibrary] = useState<Library>();
  const [folder, setFolder] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [opening, setOpening] = useState("");
  const action = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    localJson<Library>("/api/local-videos", { signal: controller.signal }).then((value) => { setLibrary(value); setFolder(value.folder); })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => { controller.abort(); action.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!initialId) return;
    const controller = new AbortController();
    void openLocalVideo(initialId, controller.signal).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [initialId]);

  async function load(event?: FormEvent) {
    event?.preventDefault();
    action.current?.abort();
    const controller = new AbortController();
    action.current = controller;
    setPending(true);
    setOpening("");
    setError("");
    try {
      const value = await localJson<Library>(event ? "/api/local-videos?op=folder" : "/api/local-videos", event ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder }), signal: controller.signal,
      } : { signal: controller.signal });
      if (!controller.signal.aborted) { setLibrary(value); setFolder(value.folder); }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally { if (!controller.signal.aborted) setPending(false); }
  }

  async function play(id: string) {
    action.current?.abort();
    const controller = new AbortController();
    action.current = controller;
    setPending(false);
    setOpening(id);
    setError("");
    try { await openLocalVideo(id, controller.signal); }
    catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (!controller.signal.aborted) setOpening(""); }
  }

  const files = library?.files.filter((file) => (file.name + " " + file.folder).toLocaleLowerCase().includes(search.toLocaleLowerCase())) ?? [];
  return <div className="grid gap-6">
    <div><h1 className="page-heading">Local Videos</h1><p className="text-sm text-muted">Play movies from a folder on this computer.</p></div>
    <form onSubmit={load} className="grid gap-3">
      <label className="grid gap-2 text-sm">Movie folder
        <input className="field w-full" placeholder="D:\Movies" value={folder} disabled={!library && !error} onChange={(event) => setFolder(event.target.value)} required />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="primary-button" type="submit" disabled={pending || !folder.trim()}><FolderOpen size={17} />{pending ? "Reading folder…" : "Open folder"}</button>
        {library?.folder && <button className="secondary-button" type="button" disabled={pending} onClick={() => void load()}><RefreshCw size={17} />Refresh</button>}
      </div>
    </form>
    {error && <p className="error-message" role="alert">{error}</p>}
    {!library && !error && <p role="status">Reading your saved movie folder…</p>}
    {opening && <div className="flex items-center gap-3" role="status"><LoaderCircle size={18} className="motion-safe:animate-spin" />Reading video, audio and subtitle tracks…
      <button type="button" className="secondary-button" onClick={() => { action.current?.abort(); setOpening(""); }}>Cancel</button></div>}
    {library?.folder && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">{library.files.length} videos</p>
        <label className="flex min-w-0 items-center gap-2"><Search size={17} /><input className="field" aria-label="Search local videos" placeholder="Search files" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      </div>
      {library.truncated && <p role="status" className="text-sm text-muted">Showing the first 3,000 videos, with a scan limit of 10,000 entries and eight subfolders deep. Choose a smaller folder to see more.</p>}
      {!files.length ? <p className="text-muted">{search ? "No files match your search." : "No supported videos were found in this folder."}</p> :
        <ul className="grid gap-2">{files.map((file) => <li key={file.id}>
          <button className="list-row flex w-full min-w-0 items-center gap-3 text-left" type="button" disabled={!!opening || pending} onClick={() => void play(file.id)}>
            <Play size={21} className="shrink-0 text-accent" /><span className="min-w-0 flex-1"><span className="block break-words font-medium">{file.name}</span>
              <span className="text-xs text-muted">{[file.folder, `${(file.size / 1024 ** 3).toFixed(2)} GB`].filter(Boolean).join(" · ")}</span></span>
          </button>
        </li>)}</ul>}
    </>}
  </div>;
}
