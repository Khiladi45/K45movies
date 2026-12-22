import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { providerApi } from "../lib/providerApi";
import { fillMissingPosters } from "../lib/tmdbPosters";

/**
 * Searches each provider in its own query, so results show up provider by
 * provider as soon as each one answers instead of after the slowest one.
 * Missing posters are filled in afterwards without holding results back.
 *
 * - `data`: every result so far, providers in the order they answered.
 * - `isLoading`: nothing to show yet while providers are still searching.
 * - `pendingCount`: providers still searching.
 */
export const useSearch = (searchQuery: string, providerIds?: string[]) => {
  const queryClient = useQueryClient();
  const query = searchQuery.trim();
  const enabled = query.length > 2;
  // When each provider first answered: poster updates later change a query's
  // timestamp, and sections must not jump when that happens.
  const firstAnswer = useRef(new Map<string, number>()).current;
  const ids = useMemo(
    () => Array.from(new Set((providerIds ?? []).filter(Boolean))),
    [providerIds],
  );

  return useQueries({
    queries: ids.map((id) => {
      const queryKey = ["search", query, id];
      return {
        queryKey,
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
          const posts = await providerApi.search(query, [id], signal);
          // Never hold search results on poster lookups.
          return fillMissingPosters(posts, signal, {
            onUpdate: (next) => queryClient.setQueryData(queryKey, next),
          });
        },
        enabled,
        staleTime: 1000 * 60 * 5,
        retry: false,
      };
    }),
    combine: (queries) => {
      const finished = queries
        .map((q, index) => ({ q, id: ids[index] }))
        .filter(({ q }) => q.isSuccess && Array.isArray(q.data))
        .map((entry) => {
          const key = `${query}\u0000${entry.id}`;
          if (!firstAnswer.has(key)) firstAnswer.set(key, entry.q.dataUpdatedAt);
          return { ...entry, at: firstAnswer.get(key)! };
        })
        .sort((a, b) => a.at - b.at);
      const data = finished.flatMap(({ q }) => q.data as any[]);
      const pendingCount = enabled
        ? queries.filter((q) => q.isPending || q.isFetching).length
        : 0;
      return {
        data,
        pendingCount,
        isLoading: pendingCount > 0 && data.length === 0,
      };
    },
  });
};
