import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { buildModelWeek } from '@/core/modelWeek'
import { analyzeRegions } from '@/core/regionalAnalysis'
import { getJson } from '@/lib/http'
import { cloudGridPoints } from '@/layers/cloudClusters'
import { isUsableTileResponse } from '@/layers/framePlayback'
import { cloudClusterTimes, daytimeVisibleTimes, freshRadarFrames, gibsTileTemplate, gibsTileUrl, rainFramesFromMaps, recentDailyDates, recentSatelliteTimes, SATELLITE, type SatelliteId } from '@/layers/tiles'
import { fetchAirQuality, fetchCloudGrid, fetchModelComparison, fetchRegionalSeries, loadForecast } from '@/providers'
import { fetchMetNorway } from '@/providers/metNorway'
import { useAppStore } from '@/store/useAppStore'

export function useForecast() {
  const place = useAppStore((state) => state.place)
  const providerId = useAppStore((state) => state.providerId)
  const model = useAppStore((state) => state.openMeteoModel)
  const keys = useAppStore((state) => state.apiKeys)
  const pushToast = useAppStore((state) => state.pushToast)
  const query = useQuery({
    queryKey: ['forecast', providerId, model, place.latitude.toFixed(4), place.longitude.toFixed(4), keys.owm, keys.weatherapi, keys.qweather, keys.qweatherHost],
    queryFn: ({ signal }) =>
      loadForecast({
        providerId,
        model,
        latitude: place.latitude,
        longitude: place.longitude,
        keys,
        signal,
      }),
    staleTime: 10 * 60 * 1000,
  })
  const seen = useRef('')
  useEffect(() => {
    const reason = query.data?.fallbackReason
    if (!query.data?.fellBack || !reason) return
    const token = `${query.dataUpdatedAt}:${reason}`
    if (seen.current === token) return
    seen.current = token
    pushToast(reason)
  }, [query.data, query.dataUpdatedAt, pushToast])
  return query
}

export function useModelWeek() {
  const place = useAppStore((state) => state.place)
  return useQuery({
    queryKey: ['models', 'v2', place.latitude.toFixed(4), place.longitude.toFixed(4)],
    queryFn: async ({ signal }) => {
      const raw = await fetchModelComparison(place.latitude, place.longitude, signal)
      return { ...raw, week: buildModelWeek(raw.days) }
    },
    staleTime: 15 * 60 * 1000,
  })
}

export function useMetSeries() {
  const place = useAppStore((state) => state.place)
  return useQuery({
    queryKey: ['met-series', place.latitude.toFixed(4), place.longitude.toFixed(4)],
    queryFn: async ({ signal }) => (await fetchMetNorway(place.latitude, place.longitude, signal)).hourly,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  })
}

export function useAirQuality() {
  const place = useAppStore((state) => state.place)
  return useQuery({
    queryKey: ['aqi', place.latitude.toFixed(4), place.longitude.toFixed(4)],
    queryFn: ({ signal }) => fetchAirQuality(place.latitude, place.longitude, signal),
    staleTime: 30 * 60 * 1000,
  })
}

export function useRegionalOutlook() {
  return useQuery({
    queryKey: ['regional-outlook'],
    queryFn: async ({ signal }) => {
      const cities = await fetchRegionalSeries(signal)
      return { ...analyzeRegions(cities), cities }
    },
    staleTime: 45 * 60 * 1000,
  })
}

export function useCloudGrid(enabled: boolean) {
  const place = useAppStore((state) => state.place)
  const points = cloudGridPoints(place)
  return useQuery({
    queryKey: ['cloud-grid', points.map((point) => `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}`).join('|')],
    enabled,
    queryFn: ({ signal }) => fetchCloudGrid(points, signal),
    staleTime: 20 * 60 * 1000,
  })
}

export function useRadarFrames(enabled: boolean) {
  return useQuery({
    queryKey: ['radar-frames'],
    enabled,
    queryFn: async ({ signal }) => {
      const payload = await getJson<{ host?: string; radar?: { past?: Array<{ time: number; path: string }> } }>(
        'https://api.rainviewer.com/public/weather-maps.json',
        signal,
      )
      const frames = freshRadarFrames(rainFramesFromMaps(payload), Date.now())
      if (!frames.length) throw new Error('降水雷达没有可用画面')
      return frames
    },
    staleTime: 8 * 60 * 1000,
  })
}

export function useSatelliteFrames(satellite: SatelliteId | null) {
  return useQuery({
    queryKey: ['satellite-frames', satellite],
    enabled: satellite != null,
    queryFn: async () => {
      if (!satellite) return ['default']
      const layer = SATELLITE[satellite]
      if (layer.cadence === 'day') return recentDailyDates(new Date(), 6)
      const candidates =
        satellite === 'vis' ? daytimeVisibleTimes(new Date(), 8) : satellite === 'cloud' ? cloudClusterTimes(new Date(), 12) : recentSatelliteTimes(new Date(), 8)
      const checks = await Promise.all(
        candidates.map(async (time) => {
          try {
            const response = await fetch(gibsTileUrl(layer, time, 0, 0, 0))
            const lengthHeader = response.headers.get('content-length')
            const length = lengthHeader == null ? null : Number(lengthHeader)
            return isUsableTileResponse(response.status, response.headers.get('content-type'), Number.isFinite(length) ? length : null)
          } catch {
            return false
          }
        }),
      )
      const seen = new Set<string>()
      const available: string[] = []
      candidates.forEach((time, index) => {
        if (!checks[index]) return
        const url = gibsTileTemplate(layer, time)
        if (seen.has(url)) return
        seen.add(url)
        available.push(time)
      })
      return available
    },
    staleTime: 10 * 60 * 1000,
  })
}
