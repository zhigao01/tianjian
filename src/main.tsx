import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { App } from './App'
import { hydrateNativeKeys } from './native/useNativeChrome'
import { useAppStore } from './store/useAppStore'
import './index.css'

if (!Capacitor.isNativePlatform()) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: true })
  })
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

useAppStore.persist.onFinishHydration(() => {
  void hydrateNativeKeys()
})
if (useAppStore.persist.hasHydrated()) void hydrateNativeKeys()
