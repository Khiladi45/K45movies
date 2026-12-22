import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { providerApi } from "../lib/providerApi";

/**
 * Searches each provider in its own query, so results show up provider by
 * provider as soon as each one answers instead of after the slowest one.
 *
 * - `data`: every result so far, providers in the order they answered.
 * - `isLoading`: nothing to show yet while providers are still searching.
 * - `pendingCount`: providers still searching.
 */
export const useSearch = (searchQuery: string, providerIds?: string[]) => {
  const query = searchQuery.trim();
  const enabled = query.length > 2;
  const ids = useMemo(
    () => Array.from(new Set((providerIds ?? []).filter(Boolean))),
    [providerIds],
  );

  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ["search", query, id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        providerApi.search(query, [id], signal),
      enabled,
      staleTime: 1000 * 60 * 5,
      retry: false,
    })),
    combine: (queries) => {
      const finished = queries
        .map((q, index) => ({ q, id: ids[index] }))
        .filter(({ q }) => q.isSuccess && Array.isArray(q.data))
        .sort((a, b) => a.q.dataUpdatedAt - b.q.dataUpdatedAt);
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
