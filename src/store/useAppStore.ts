import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { emptyLlm, type LlmSettings } from '@/core/llmAnalysis'
import type { ApiKeys, Place, ProviderId, Units } from '@/types/weather'
import type { BasemapId, SatelliteId } from '@/layers/tiles'
import { BEIJING, readCoordinates } from '@/geo/geolocate'
import { resolveAdministrativePlace } from '@/geo/reverseGeocode'

export type ThemeMode = 'light' | 'dark' | 'system'
export type MenuId = 'layers' | 'basemap' | 'provider' | null
export type PanelTab = 'forecast' | 'outlook'

export interface MapFocus {
  lat: number
  lon: number
  zoom: number
  nonce: number
}

interface ToastItem {
  id: number
  text: string
}

interface AppState {
  place: Place
  /** True after the user picks a search result or a map point. Launch GPS will not override it. */
  manualPin: boolean
  locating: boolean
  providerId: ProviderId
  openMeteoModel: string
  units: Units
  theme: ThemeMode
  basemap: BasemapId
  radarOn: boolean
  satellite: SatelliteId | null
  owmLayer: 'none' | 'precipitation' | 'clouds'
  radarOpacity: number
  satelliteOpacity: number
  apiKeys: ApiKeys
  llm: LlmSettings
  recent: Place[]
  panelTab: PanelTab
  mapOpen: boolean
  searchOpen: boolean
  settingsOpen: boolean
  menu: MenuId
  mapFocus: MapFocus | null
  toasts: ToastItem[]
  setPlace: (place: Place) => void
  rememberPlace: (place: Place) => void
  setManualPin: (manualPin: boolean) => void
  setLocating: (locating: boolean) => void
  relocate: (manual: boolean) => Promise<void>
  setProviderId: (providerId: ProviderId) => void
  setOpenMeteoModel: (model: string) => void
  setUnits: (units: Units) => void
  setTheme: (theme: ThemeMode) => void
  setBasemap: (basemap: BasemapId) => void
  setRadarOn: (radarOn: boolean) => void
  setSatellite: (satellite: SatelliteId | null) => void
  setOwmLayer: (owmLayer: 'none' | 'precipitation' | 'clouds') => void
  setRadarOpacity: (radarOpacity: number) => void
  setSatelliteOpacity: (satelliteOpacity: number) => void
  setApiKeys: (apiKeys: ApiKeys) => void
  setLlm: (llm: LlmSettings) => void
  setPanelTab: (panelTab: PanelTab) => void
  setMapOpen: (mapOpen: boolean) => void
  setSearchOpen: (searchOpen: boolean) => void
  setSettingsOpen: (settingsOpen: boolean) => void
  setMenu: (menu: MenuId) => void
  focusMap: (lat: number, lon: number, zoom: number) => void
  pushToast: (text: string) => void
  dismissToast: (id: number) => void
}

const emptyKeys = (): ApiKeys => ({
  owm: import.meta.env.VITE_OWM_KEY ?? '',
  weatherapi: import.meta.env.VITE_WEATHERAPI_KEY ?? '',
  qweather: import.meta.env.VITE_QWEATHER_KEY ?? '',
  qweatherHost: import.meta.env.VITE_QWEATHER_HOST ?? '',
  amap: import.meta.env.VITE_AMAP_KEY ?? '',
})

let toastSeq = 1

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      place: BEIJING,
      manualPin: false,
      locating: false,
      providerId: 'open-meteo',
      openMeteoModel: 'best_match',
      units: 'metric',
      theme: 'system',
      basemap: 'standard',
      radarOn: false,
      satellite: null,
      owmLayer: 'none',
      radarOpacity: 0.72,
      satelliteOpacity: 0.78,
      apiKeys: emptyKeys(),
      llm: emptyLlm(),
      recent: [],
      panelTab: 'forecast',
      mapOpen: false,
      searchOpen: false,
      settingsOpen: false,
      menu: null,
      mapFocus: null,
      toasts: [],
      setPlace: (place) => set({ place }),
      rememberPlace: (place) => {
        const recent = [place, ...get().recent.filter((item) => item.name !== place.name || Math.abs(item.latitude - place.latitude) > 0.02)].slice(0, 8)
        set({ place, recent, manualPin: true, menu: null, searchOpen: false })
      },
      setManualPin: (manualPin) => set({ manualPin }),
      setLocating: (locating) => set({ locating }),
      relocate: async (manual) => {
        if (get().locating) return
        set({ locating: true })
        try {
          const coords = await readCoordinates()
          if (!coords) {
            if (manual) get().pushToast('没有拿到定位，继续显示当前地点')
            return
          }
          if (!manual && get().manualPin) return
          const keys = get().apiKeys
          const place = await resolveAdministrativePlace(coords.latitude, coords.longitude, {
            qweatherKey: keys.qweather,
            qweatherHost: keys.qweatherHost,
            amapKey: keys.amap,
          })
          if (!manual && get().manualPin) return
          set({ place, manualPin: manual ? false : get().manualPin })
        } finally {
          set({ locating: false })
        }
      },
      setProviderId: (providerId) => set({ providerId, menu: null }),
      setOpenMeteoModel: (openMeteoModel) => set({ openMeteoModel, menu: null }),
      setUnits: (units) => set({ units }),
      setTheme: (theme) => set({ theme }),
      setBasemap: (basemap) => set({ basemap, menu: null }),
      setRadarOn: (radarOn) => set({ radarOn }),
      setSatellite: (satellite) => set({ satellite }),
      setOwmLayer: (owmLayer) => set({ owmLayer }),
      setRadarOpacity: (radarOpacity) => set({ radarOpacity }),
      setSatelliteOpacity: (satelliteOpacity) => set({ satelliteOpacity }),
      setApiKeys: (apiKeys) => set({ apiKeys }),
      setLlm: (llm) => set({ llm }),
      setPanelTab: (panelTab) => set({ panelTab }),
      setMapOpen: (mapOpen) => set({ mapOpen, menu: mapOpen ? get().menu : null }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen, menu: settingsOpen ? null : get().menu }),
      setMenu: (menu) => set({ menu }),
      focusMap: (lat, lon, zoom) => set({ mapFocus: { lat, lon, zoom, nonce: Date.now() }, mapOpen: true, menu: null }),
      pushToast: (text) => {
        const id = toastSeq
        toastSeq += 1
        set({ toasts: [...get().toasts, { id, text }].slice(-3) })
        window.setTimeout(() => get().dismissToast(id), 4200)
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),
    }),
    {
      name: 'east-asia-weather',
      partialize: (state) => ({
        place: state.place,
        manualPin: state.manualPin,
        providerId: state.providerId,
        openMeteoModel: state.openMeteoModel,
        units: state.units,
        theme: state.theme,
        basemap: state.basemap,
        radarOn: state.radarOn,
        satellite: state.satellite,
        owmLayer: state.owmLayer,
        radarOpacity: state.radarOpacity,
        satelliteOpacity: state.satelliteOpacity,
        apiKeys: state.apiKeys,
        llm: state.llm,
        recent: state.recent,
      }),
    },
  ),
)
