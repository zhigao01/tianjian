import { useEffect } from 'react'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { QUERY_MAX_AGE, queryClient, queryPersister } from '@/lib/queryClient'
import { useResolvedTheme } from '@/hooks/useTheme'
import { useNativeChrome, useNativeKeySync } from '@/native/useNativeChrome'
import { HomeScreen } from '@/components/home/HomeScreen'
import { MapDrawer } from '@/components/map/MapDrawer'
import { SearchSheet, SettingsModal, Toasts } from '@/components/chrome/Chrome'
import { useAppStore } from '@/store/useAppStore'

export function App() {
  const theme = useResolvedTheme()
  useNativeChrome(theme)
  useNativeKeySync()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const state = useAppStore.getState()
      if (state.menu) state.setMenu(null)
      else if (state.settingsOpen) state.setSettingsOpen(false)
      else if (state.searchOpen) state.setSearchOpen(false)
      else if (state.mapOpen) state.setMapOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: QUERY_MAX_AGE,
        buster: 'tile-catalogs-unpersisted',
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => {
            const head = query.queryKey[0]
            if (head === 'radar-frames' || head === 'satellite-frames') return false
            return query.state.status === 'success'
          },
        },
      }}
    >
      <div className="relative h-[100dvh] overflow-hidden">
        <HomeScreen />
        <MapDrawer />
        <Toasts />
        <SearchSheet />
        <SettingsModal />
      </div>
    </PersistQueryClientProvider>
  )
}
