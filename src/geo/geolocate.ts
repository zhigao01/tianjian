import { Capacitor } from '@capacitor/core'
import type { Place } from '@/types/weather'

export const BEIJING: Place = {
  name: '北京',
  admin: '北京',
  country: '中国',
  latitude: 39.9042,
  longitude: 116.4074,
  precision: 'city',
}

export const GEO_ATTEMPTS: PositionOptions[] = [
  { enableHighAccuracy: true, timeout: 9_000, maximumAge: 0 },
  { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
]

export async function tryPositionAttempts(
  read: (options: PositionOptions) => Promise<{ latitude: number; longitude: number }>,
): Promise<{ latitude: number; longitude: number } | null> {
  for (const options of GEO_ATTEMPTS) {
    try {
      const coords = await read(options)
      if (Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) return coords
    } catch {
      /* high accuracy often times out indoors; the next attempt is coarser */
    }
  }
  return null
}

async function readWebPosition(options: PositionOptions): Promise<{ latitude: number; longitude: number }> {
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('no geolocation'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })
  return { latitude: position.coords.latitude, longitude: position.coords.longitude }
}

export async function readCoordinates(): Promise<{ latitude: number; longitude: number } | null> {
  if (Capacitor.isNativePlatform()) {
    const { Geolocation } = await import('@capacitor/geolocation')
    return tryPositionAttempts(async (options) => {
      const position = await Geolocation.getCurrentPosition(options)
      return { latitude: position.coords.latitude, longitude: position.coords.longitude }
    })
  }
  return tryPositionAttempts(readWebPosition)
}

/** Coordinates only. Callers reverse-geocode them. Falls back to the last place when GPS is denied or times out. */
export async function geolocate(fallback: Place = BEIJING): Promise<Place> {
  const coords = await readCoordinates()
  if (!coords) return fallback
  return {
    name: '当前位置',
    latitude: coords.latitude,
    longitude: coords.longitude,
    precision: 'coordinate',
  }
}
