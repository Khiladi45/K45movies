import { QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PERF_LOGS } from "./perf";

// Persisted provider data is shown at once on the next launch and refreshed
// in the background, so the home screen does not wait on the network.
const PERSIST_MAX_AGE = 1000 * 60 * 60 * 24 * 3; // 3 days

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // Data is fresh for 5 minutes
      // Kept in memory long enough to be persisted and reused next launch.
      gcTime: PERSIST_MAX_AGE,
      retry: 2, // Retry failed requests twice
      refetchOnWindowFocus: false, // Don't refetch when user switches apps
    },
  },
});

/** Bump when the shape of persisted provider data changes. */
export const QUERY_CACHE_BUSTER = "provider-cache-v1";

// Only browse data is worth keeping: catalog rows, posts, details and
// episodes. Stream links are signed and expire, so they are never saved.
const PERSISTED_KEYS = new Set(["catalog", "posts", "meta", "episodes"]);

export const queryPersistOptions = {
  persister: createAsyncStoragePersister({
    storage: AsyncStorage,
    key: "k45-query-cache",
    throttleTime: 2000,
    serialize: (client: unknown) => {
      const started = Date.now();
      const text = JSON.stringify(client);
      if (PERF_LOGS) {
        console.log(
          `[perf] query cache saved: ${text.length} chars in ${Date.now() - started}ms`,
        );
      }
      return text;
    },
  }),
  maxAge: PERSIST_MAX_AGE,
  buster: QUERY_CACHE_BUSTER,
  dehydrateOptions: {
    shouldDehydrateQuery: (query: any) =>
      query.state.status === "success" &&
      PERSISTED_KEYS.has(String(query.queryKey?.[0])),
  },
};
