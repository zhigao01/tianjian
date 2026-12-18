import type { DayPoint, HourPoint, WeatherBundle } from '@/types/weather'
import { getJson, HttpError } from '@/lib/http'
import { weatherApiIcon } from './weatherCodes'
import { timezoneFor } from './timezone'

interface WeatherApiHour {
  time_epoch: number
  temp_c: number
  feelslike_c: number
  humidity: number
  wind_kph: number
  precip_mm: number
  chance_of_rain?: number
  is_day: number
  condition: { text: string; code: number }
}

interface WeatherApiDay {
  date: string
  day: {
    maxtemp_c: number
    mintemp_c: number
    totalprecip_mm: number
    daily_chance_of_rain?: number
    maxwind_kph: number
    uv?: number
    condition: { text: string; code: number }
  }
  astro?: { sunrise?: string; sunset?: string }
  hour?: WeatherApiHour[]
}

interface WeatherApiPayload {
  current?: {
    temp_c: number
    feelslike_c: number
    humidity: number
    wind_kph: number
    wind_degree: number
    pressure_mb: number
    precip_mm: number
    cloud: number
    vis_km: number
    is_day: number
    last_updated_epoch: number
    condition: { text: string; code: number }
  }
  forecast?: { forecastday?: WeatherApiDay[] }
  error?: { code?: number; message?: string }
}

export function weatherApiUrl(latitude: number, longitude: number, apiKey: string): string {
  const params = new URLSearchParams({
    key: apiKey,
    q: `${latitude},${longitude}`,
    days: '3',
    aqi: 'no',
    lang: 'zh',
  })
  return `https://api.weatherapi.com/v1/forecast.json?${params.toString()}`
}

export function parseWeatherApi(payload: WeatherApiPayload, latitude: number, longitude: number): WeatherBundle {
  if (payload.error?.code) {
    const status = payload.error.code === 2006 || payload.error.code === 2008 || payload.error.code === 1002 ? 401 : 500
    throw new HttpError(status)
  }
  const current = payload.current
  if (!current) throw new Error('WeatherAPI 没有返回实况')
  const zone = timezoneFor(latitude, longitude)
  const days = payload.forecast?.forecastday ?? []
  const hourly: HourPoint[] = days.flatMap((day) =>
    (day.hour ?? []).map((hour) => {
      const desc = weatherApiIcon(hour.condition.code, hour.is_day === 1)
      return {
        time: new Date(hour.time_epoch * 1000).toISOString(),
        temperature: hour.temp_c,
        precipProbability: hour.chance_of_rain ?? null,
        precipitation: hour.precip_mm,
        weatherCode: desc.code,
        icon: desc.icon,
        windSpeed: hour.wind_kph,
        humidity: hour.humidity,
        apparentTemperature: hour.feelslike_c,
        isDay: hour.is_day === 1,
      }
    }),
  )
  const daily: DayPoint[] = days.map((day) => {
    const desc = weatherApiIcon(day.day.condition.code, true)
    return {
      date: day.date,
      weatherCode: desc.code,
      icon: desc.icon,
      weatherText: day.day.condition.text || '多云',
      tempMax: day.day.maxtemp_c,
      tempMin: day.day.mintemp_c,
      precipitationSum: day.day.totalprecip_mm,
      precipProbability: day.day.daily_chance_of_rain ?? null,
      windSpeedMax: day.day.maxwind_kph,
      uvIndexMax: day.day.uv,
    }
  })
  const desc = weatherApiIcon(current.condition.code, current.is_day === 1)
  return {
    providerId: 'weatherapi',
    providerName: 'WeatherAPI',
    latitude,
    longitude,
    timezone: zone.timeZone,
    utcOffsetSeconds: zone.offsetSeconds,
    current: {
      temperature: current.temp_c,
      apparentTemperature: current.feelslike_c,
      humidity: current.humidity,
      windSpeed: current.wind_kph,
      windDirection: current.wind_degree,
      pressure: current.pressure_mb,
      precipitation: current.precip_mm,
      cloudCover: current.cloud,
      visibility: current.vis_km * 1000,
      weatherCode: desc.code,
      weatherText: current.condition.text || desc.icon,
      icon: desc.icon,
      isDay: current.is_day === 1,
      observedAt: new Date(current.last_updated_epoch * 1000).toISOString(),
    },
    hourly,
    daily,
    attribution: ['预报数据 WeatherAPI.com（免费档约 3 天）'],
  }
}

export async function fetchWeatherApi(latitude: number, longitude: number, apiKey: string, signal?: AbortSignal): Promise<WeatherBundle> {
  if (!apiKey.trim()) throw new HttpError(401)
  const payload = await getJson<WeatherApiPayload>(weatherApiUrl(latitude, longitude, apiKey.trim()), signal)
  return parseWeatherApi(payload, latitude, longitude)
}
