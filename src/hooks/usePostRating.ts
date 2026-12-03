// Star rating for a provider post (Provider Based layout). Providers give no
// rating on their lists, so the title + year read from the post title are
// looked up on TMDB once and cached for 7 days (also "not found"). At most
// 3 lookups run at a time; no confident match means no stars, never a wrong one.
import { useQuery } from "@tanstack/react-query";
import { createMMKV } from "react-native-mmkv";
import { searchTmdb } from "@/lib/tmdbApi";
import { bestRating, cleanTitle, normTitle as norm, yearOf } from "@/lib/printTag";

const storage = createMMKV({ id: "k45-post-ratings" });
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MAX_PARALLEL = 3;

let running = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function lookup(title: string, year: number | null): Promise<number> {
  const key = `${norm(title)}|${year ?? ""}`;
  try {
    const cached = JSON.parse(storage.getString(key) || "null");
    if (cached && Date.now() - cached.at < WEEK) return cached.rating || 0;
  } catch {}
  const results = await limited(() => searchTmdb(title));
  const rating = bestRating(results as any, title, year);
  try {
    storage.set(key, JSON.stringify({ rating, at: Date.now() }));
  } catch {}
  return rating;
}

/** ★ rating for a provider post title (0 while loading or when unknown). */
export function usePostRating(postTitle: string | null | undefined, enabled = true): number {
  const title = cleanTitle(postTitle);
  const year = yearOf(postTitle);
  const { data } = useQuery({
    queryKey: ["postRating", norm(title), year],
    queryFn: () => lookup(title, year),
    enabled: enabled && title.length > 1,
    staleTime: WEEK,
    gcTime: 60 * 60 * 1000,
    retry: 0,
  });
  return data || 0;
}
