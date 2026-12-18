import type { DayPoint, HourPoint, WeatherBundle } from '@/types/weather'
import { getJson } from '@/lib/http'
import { describeMetSymbol } from './weatherCodes'
import { timezoneFor } from './timezone'

interface MetEntry {
  time: string
  data: {
    instant?: { details?: Record<string, number> }
    next_1_hours?: MetPeriod
    next_6_hours?: MetPeriod
    next_12_hours?: MetPeriod
  }
}

interface MetPeriod {
  summary?: { symbol_code?: string }
  details?: { precipitation_amount?: number }
}

export function metNorwayUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    lat: latitude.toFixed(5),
    lon: longitude.toFixed(5),
  })
  return `https://api.met.no/weatherapi/locationforecast/2.0/compact?${params.toString()}`
}

function symbolOf(entry: MetEntry): string {
  return (
    entry.data.next_1_hours?.summary?.symbol_code ??
    entry.data.next_6_hours?.summary?.symbol_code ??
    entry.data.next_12_hours?.summary?.symbol_code ??
    'cloudy'
  )
}

function precipOf(entry: MetEntry): number {
  const one = entry.data.next_1_hours?.details?.precipitation_amount
  if (typeof one === 'number') return one
  const six = entry.data.next_6_hours?.details?.precipitation_amount
  if (typeof six === 'number') return six
  return 0
}

function localDate(isoUtc: string, offsetSeconds: number): string {
  return new Date(new Date(isoUtc).getTime() + offsetSeconds * 1000).toISOString().slice(0, 10)
}

export function parseMetNorway(payload: unknown, latitude: number, longitude: number): WeatherBundle {
  const root = payload as { properties?: { timeseries?: MetEntry[] } }
  const series = root.properties?.timeseries ?? []
  if (!series.length) throw new Error('MET Norway 没有返回时间序列')
  const zone = timezoneFor(latitude, longitude)
  const hourly: HourPoint[] = series.slice(0, 72).map((entry) => {
    const details = entry.data.instant?.details ?? {}
    const desc = describeMetSymbol(symbolOf(entry))
    const temp = details.air_temperature ?? 0
    return {
      time: entry.time,
      temperature: temp,
      precipProbability: null,
      precipitation: precipOf(entry),
      weatherCode: desc.code,
      icon: desc.icon,
      windSpeed: (details.wind_speed ?? 0) * 3.6,
      humidity: details.relative_humidity ?? 0,
      apparentTemperature: temp,
      isDay: desc.isDay,
    }
  })
  const byDate = new Map<string, HourPoint[]>()
  for (const hour of hourly) {
    const key = localDate(hour.time, zone.offsetSeconds)
    const list = byDate.get(key) ?? []
    list.push(hour)
    byDate.set(key, list)
  }
  const daily: DayPoint[] = [...byDate.entries()].slice(0, 7).map(([date, hours]) => {
    const temps = hours.map((hour) => hour.temperature)
    const worst = hours.reduce((best, hour) => (hour.weatherCode > best.weatherCode ? hour : best), hours[0])
    return {
      date,
      weatherCode: worst.weatherCode,
      icon: worst.icon,
      weatherText: describeMetSymbol(symbolOf(series.find((entry) => entry.time === worst.time) ?? series[0])).text,
      tempMax: Math.max(...temps),
      tempMin: Math.min(...temps),
      precipitationSum: hours.reduce((sum, hour) => sum + hour.precipitation, 0),
      precipProbability: null,
      windSpeedMax: Math.max(...hours.map((hour) => hour.windSpeed)),
    }
  })
  const first = series[0]
  const details = first.data.instant?.details ?? {}
  const desc = describeMetSymbol(symbolOf(first))
  const temp = details.air_temperature ?? 0
  return {
    providerId: 'met-norway',
    providerName: 'MET Norway',
    latitude,
    longitude,
    timezone: zone.timeZone,
    utcOffsetSeconds: zone.offsetSeconds,
    current: {
      temperature: temp,
      apparentTemperature: temp,
      humidity: details.relative_humidity ?? 0,
      windSpeed: (details.wind_speed ?? 0) * 3.6,
      windDirection: details.wind_from_direction ?? 0,
      pressure: details.air_pressure_at_sea_level ?? 0,
      precipitation: precipOf(first),
      cloudCover: details.cloud_area_fraction ?? 0,
      weatherCode: desc.code,
      weatherText: desc.text,
      icon: desc.icon,
      isDay: desc.isDay,
      observedAt: first.time,
    },
    hourly,
    daily,
    attribution: ['预报数据 MET Norway（挪威气象局）'],
  }
}

export async function fetchMetNorway(latitude: number, longitude: number, signal?: AbortSignal): Promise<WeatherBundle> {
  const payload = await getJson<unknown>(metNorwayUrl(latitude, longitude), signal)
  return parseMetNorway(payload, latitude, longitude)
}
