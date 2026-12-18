import { getJson } from '@/lib/http'
import { fetchGeocode } from '@/providers/openMeteo'
import type { Place } from '@/types/weather'
import { placesFromNominatimResults, precisionRank } from './placeFormat'

export const SEARCH_DEBOUNCE_MS = 520
const SEARCH_TTL_MS = 10 * 60 * 1000
const searchCache = new Map<string, { at: number; places: Place[] }>()

export function nominatimSearchUrl(query: string): string {
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    addressdetails: '1',
    'accept-language': 'zh-CN',
    limit: '6',
  })
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`
}

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLon = (bLon - aLon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function samePlace(a: Place, b: Place): boolean {
  const distance = distanceKm(a.latitude, a.longitude, b.latitude, b.longitude)
  if (distance < 0.4) return true
  const related = a.name === b.name || a.name.includes(b.name) || b.name.includes(a.name)
  return distance < 12 && related
}

function preferPlace(current: Place, next: Place): Place {
  const rankGap = precisionRank(next.precision) - precisionRank(current.precision)
  if (rankGap > 0) return { ...next, latitude: next.latitude || current.latitude, longitude: next.longitude || current.longitude }
  if (rankGap < 0) return current
  const currentParts = current.admin?.split('·').length ?? 0
  const nextParts = next.admin?.split('·').length ?? 0
  if (nextParts !== currentParts) return nextParts > currentParts ? next : current
  return (next.admin?.length ?? 0) > (current.admin?.length ?? 0) ? next : current
}

export function mergePlaceResults(groups: Place[][], query: string): Place[] {
  const merged: Place[] = []
  for (const place of groups.flat()) {
    if (!place.name || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue
    const index = merged.findIndex((item) => samePlace(item, place))
    if (index < 0) merged.push(place)
    else merged[index] = preferPlace(merged[index], place)
  }
  const needle = query.trim()
  return merged
    .sort((a, b) => score(b, needle) - score(a, needle))
    .slice(0, 8)
}

function score(place: Place, query: string): number {
  let value = precisionRank(place.precision)
  if (place.name === query) value += 50
  else if (place.name.startsWith(query)) value += 28
  else if (query && place.name.includes(query)) value += 14
  if (place.country === '中国') value += 8
  value += Math.min(6, place.admin?.split('·').length ?? 0)
  return value
}

async function fetchNominatimSearch(query: string, signal?: AbortSignal): Promise<Place[]> {
  const payload = await getJson<unknown>(nominatimSearchUrl(query), signal, 8000)
  return placesFromNominatimResults(payload)
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const trimmed = query.trim()
  if (!trimmed) return []
  const key = trimmed.toLocaleLowerCase('zh-CN')
  const cached = searchCache.get(key)
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) return cached.places
  const [meteo, nominatim] = await Promise.all([
    fetchGeocode(trimmed, signal).catch(() => [] as Place[]),
    fetchNominatimSearch(trimmed, signal).catch(() => [] as Place[]),
  ])
  const places = mergePlaceResults([nominatim, meteo], trimmed)
  searchCache.set(key, { at: Date.now(), places })
  return places
}

export { mergeSelectedPlace } from './placeFormat'

export const SUGGESTED_PLACES: Place[] = [
  { name: '北京', country: '中国', latitude: 39.9042, longitude: 116.4074, precision: 'city' },
  { name: '上海', admin: '上海', country: '中国', latitude: 31.2304, longitude: 121.4737, precision: 'city' },
  { name: '广州', admin: '广东省 · 广州市', country: '中国', latitude: 23.1291, longitude: 113.2644, precision: 'city' },
  { name: '成都', admin: '四川省 · 成都市', country: '中国', latitude: 30.5728, longitude: 104.0668, precision: 'city' },
  { name: '宏村', admin: '安徽省 · 黄山市', country: '中国', latitude: 30.004784, longitude: 117.984731, precision: 'village' },
  { name: '东京', admin: '东京都', country: '日本', latitude: 35.6762, longitude: 139.6503, precision: 'city' },
  { name: '首尔', admin: '首尔特别市', country: '韩国', latitude: 37.5665, longitude: 126.978, precision: 'city' },
  { name: '香港', country: '中国', latitude: 22.3193, longitude: 114.1694, precision: 'city' },
  { name: '台北', country: '中国', latitude: 25.033, longitude: 121.5654, precision: 'city' },
]
