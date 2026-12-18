import { Capacitor } from '@capacitor/core'
import { useEffect } from 'react'
import type { ApiKeys } from '@/types/weather'
import { useAppStore } from '@/store/useAppStore'

export function useNativeChrome(theme: 'light' | 'dark') {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let removed = false
    let listener: { remove: () => Promise<void> } | undefined
    void (async () => {
      const { StatusBar, Style } = await import('@capacitor/status-bar')
      await StatusBar.setOverlaysWebView({ overlay: true })
      await StatusBar.setStyle({ style: theme === 'dark' ? Style.Light : Style.Dark })
      const { App } = await import('@capacitor/app')
      const handle = await App.addListener('backButton', () => {
        const state = useAppStore.getState()
        if (state.menu) {
          state.setMenu(null)
          return
        }
        if (state.settingsOpen) {
          state.setSettingsOpen(false)
          return
        }
        if (state.searchOpen) {
          state.setSearchOpen(false)
          return
        }
        if (state.mapOpen) {
          state.setMapOpen(false)
          return
        }
        void App.exitApp()
      })
      if (removed) void handle.remove()
      else listener = handle
    })()
    return () => {
      removed = true
      void listener?.remove()
    }
  }, [theme])
}

export function useNativeKeySync() {
  const apiKeys = useAppStore((state) => state.apiKeys)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    void import('@capacitor/preferences').then(({ Preferences }) =>
      Preferences.set({ key: 'east-asia-api-keys', value: JSON.stringify(apiKeys) }),
    )
  }, [apiKeys])
}

export async function hydrateNativeKeys(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const { Preferences } = await import('@capacitor/preferences')
  const stored = await Preferences.get({ key: 'east-asia-api-keys' })
  if (!stored.value) return
  const parsed = JSON.parse(stored.value) as Partial<ApiKeys>
  const current = useAppStore.getState().apiKeys
  useAppStore.getState().setApiKeys({
    owm: parsed.owm || current.owm,
    weatherapi: parsed.weatherapi || current.weatherapi,
    qweather: parsed.qweather || current.qweather,
    qweatherHost: parsed.qweatherHost || current.qweatherHost,
    amap: parsed.amap || current.amap,
  })
}
