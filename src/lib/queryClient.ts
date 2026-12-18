import { QueryClient } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { readPersistedQueryCache } from '@/lib/persistedCache'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24,
      retry: 1,
      refetchOnWindowFocus: false,
      networkMode: 'offlineFirst',
    },
  },
})

export const queryPersister = createSyncStoragePersister({
  storage: window.localStorage,
  key: 'east-asia-weather-cache',
  deserialize: (cached) => readPersistedQueryCache(cached) as ReturnType<typeof JSON.parse>,
})

export const QUERY_MAX_AGE = 1000 * 60 * 60 * 24
