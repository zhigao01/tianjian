import { getJson } from '@/lib/http'
import { qweatherHost } from '@/providers/qweather'
import type { Place } from '@/types/weather'
import {
  composePlace,
  levelsFromAmap,
  levelsFromBigDataCloud,
  levelsFromNominatim,
  levelsFromQWeather,
  precisionRank,
  type AdminLevels,
} from './placeFormat'

const REVERSE_TTL_MS = 10 * 60 * 1000
const reverseCache = new Map<string, { at: number; place: Place }>()

export function nominatimReverseUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: latitude.toFixed(6),
    lon: longitude.toFixed(6),
    zoom: '18',
    addressdetails: '1',
    'accept-language': 'zh-CN',
  })
  return `https://nominatim.openstreetmap.org/reverse?${params.toString()}`
}

export function bigDataCloudReverseUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(6),
    longitude: longitude.toFixed(6),
    localityLanguage: 'zh',
  })
  return `https://api.bigdatacloud.net/data/reverse-geocode-client?${params.toString()}`
}

export interface ReverseAdapters {
  nominatim: (latitude: number, longitude: number, signal?: AbortSignal) => Promise<AdminLevels | null>
  bigDataCloud: (latitude: number, longitude: number, signal?: AbortSignal) => Promise<AdminLevels | null>
  qweather?: (latitude: number, longitude: number, signal?: AbortSignal) => Promise<AdminLevels | null>
  amap?: (latitude: number, longitude: number, signal?: AbortSignal) => Promise<AdminLevels | null>
}

export interface ResolveOptions {
  signal?: AbortSignal
  adapters?: Partial<ReverseAdapters>
  qweatherKey?: string
  qweatherHost?: string
  amapKey?: string
}

async function fetchNominatimLevels(latitude: number, longitude: number, signal?: AbortSignal): Promise<AdminLevels | null> {
  const payload = await getJson<unknown>(nominatimReverseUrl(latitude, longitude), signal, 8000)
  const row = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
  if (row.error) return null
  if (!row.address && !row.display_name) return null
  return levelsFromNominatim(row.address, typeof row.display_name === 'string' ? row.display_name : '')
}

async function fetchBigDataCloudLevels(latitude: number, longitude: number, signal?: AbortSignal): Promise<AdminLevels | null> {
  const payload = await getJson<unknown>(bigDataCloudReverseUrl(latitude, longitude), signal, 8000)
  return levelsFromBigDataCloud(payload)
}

async function fetchQWeatherLevels(latitude: number, longitude: number, apiKey: string, host: string, signal?: AbortSignal): Promise<AdminLevels | null> {
  const params = new URLSearchParams({
    location: `${longitude.toFixed(5)},${latitude.toFixed(5)}`,
    key: apiKey.trim(),
  })
  const payload = await getJson<unknown>(`${qweatherHost(host)}/geo/v2/city/lookup?${params.toString()}`, signal, 8000)
  return levelsFromQWeather(payload)
}

async function fetchAmapLevels(latitude: number, longitude: number, apiKey: string, signal?: AbortSignal): Promise<AdminLevels | null> {
  const params = new URLSearchParams({
    key: apiKey.trim(),
    location: `${longitude.toFixed(6)},${latitude.toFixed(6)}`,
    extensions: 'all',
    output: 'json',
  })
  const payload = await getJson<unknown>(`https://restapi.amap.com/v3/geocode/regeo?${params.toString()}`, signal, 8000)
  return levelsFromAmap(payload)
}

/**
 * Resolve a coordinate to a village, township, or county.
 * Nominatim is first (zoom 18). BigDataCloud is the keyless fallback.
 * A configured 和风 or 高德 key is only used when the free sources stay at city level or fail.
 */
export async function resolveAdministrativePlace(latitude: number, longitude: number, options: ResolveOptions = {}): Promise<Place> {
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
  if (!options.adapters) {
    const cached = reverseCache.get(cacheKey)
    if (cached && Date.now() - cached.at < REVERSE_TTL_MS) return cached.place
  }
  const adapters: ReverseAdapters = {
    nominatim: fetchNominatimLevels,
    bigDataCloud: fetchBigDataCloudLevels,
    ...options.adapters,
  }
  const steps: Array<() => Promise<AdminLevels | null>> = [
    () => adapters.nominatim(latitude, longitude, options.signal),
    () => adapters.bigDataCloud(latitude, longitude, options.signal),
  ]
  if (options.qweatherKey?.trim() && options.qweatherHost?.trim()) {
    steps.push(() =>
      (adapters.qweather ?? ((lat, lon, signal) => fetchQWeatherLevels(lat, lon, options.qweatherKey!, options.qweatherHost!, signal)))(
        latitude,
        longitude,
        options.signal,
      ),
    )
  }
  if (options.amapKey?.trim()) {
    steps.push(() => (adapters.amap ?? ((lat, lon, signal) => fetchAmapLevels(lat, lon, options.amapKey!, signal)))(latitude, longitude, options.signal))
  }

  let best: Place | null = null
  for (const step of steps) {
    try {
      const levels = await step()
      if (!levels) continue
      const place = composePlace(levels, latitude, longitude)
      if (place.precision === 'coordinate') continue
      if (!best || precisionRank(place.precision) > precisionRank(best.precision)) best = place
      if (place.precision === 'village' || place.precision === 'township') {
        best = place
        break
      }
    } catch {
      /* try the next source */
    }
  }
  const resolved = best ?? composePlace({}, latitude, longitude)
  if (!options.adapters) reverseCache.set(cacheKey, { at: Date.now(), place: resolved })
  return resolved
}
