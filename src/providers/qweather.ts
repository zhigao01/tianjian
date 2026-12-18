import type { DayPoint, HourPoint, WeatherBundle } from '@/types/weather'
import { getJson, HttpError } from '@/lib/http'
import { qweatherIcon } from './weatherCodes'
import { timezoneFor } from './timezone'

interface QwNow {
  temp?: string
  feelsLike?: string
  humidity?: string
  windSpeed?: string
  wind360?: string
  pressure?: string
  precip?: string
  cloud?: string
  vis?: string
  text?: string
  icon?: string
  obsTime?: string
}

interface QwHour {
  fxTime?: string
  temp?: string
  pop?: string
  precip?: string
  icon?: string
  text?: string
  windSpeed?: string
  humidity?: string
}

interface QwDay {
  fxDate?: string
  tempMax?: string
  tempMin?: string
  iconDay?: string
  textDay?: string
  precip?: string
  windSpeedDay?: string
  sunrise?: string
  sunset?: string
  uvIndex?: string
}

interface QwPayload {
  code?: string
  now?: QwNow
  hourly?: QwHour[]
  daily?: QwDay[]
}

export function qweatherHost(host: string): string {
  const trimmed = host.trim().replace(/\/$/, '')
  if (!trimmed) throw new HttpError(401)
  if (trimmed.startsWith('http://')) throw new HttpError(400)
  return trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`
}

function locationOf(latitude: number, longitude: number): string {
  return `${longitude.toFixed(5)},${latitude.toFixed(5)}`
}

export function qweatherUrl(host: string, path: string, latitude: number, longitude: number, apiKey: string): string {
  const params = new URLSearchParams({ location: locationOf(latitude, longitude), key: apiKey })
  return `${qweatherHost(host)}${path}?${params.toString()}`
}

function n(value: string | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function nullable(value: string | undefined): number | null {
  if (value == null || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function assertCode(code: string | undefined): void {
  if (code === '200') return
  if (code === '401' || code === '403' || code === '402' || code === '204') throw new HttpError(401)
  if (code === '429') throw new HttpError(429)
  throw new Error(`和风天气返回 ${code ?? '未知错误'}`)
}

export function parseQWeather(nowPayload: QwPayload, hourPayload: QwPayload, dayPayload: QwPayload, latitude: number, longitude: number): WeatherBundle {
  assertCode(nowPayload.code)
  assertCode(hourPayload.code)
  assertCode(dayPayload.code)
  const now = nowPayload.now
  if (!now) throw new Error('和风天气没有返回实况')
  const zone = timezoneFor(latitude, longitude)
  const nowIcon = qweatherIcon(now.icon ?? '', now.text ?? '')
  const hourly: HourPoint[] = (hourPayload.hourly ?? []).map((hour) => {
    const icon = qweatherIcon(hour.icon ?? '', hour.text ?? '')
    const rawTime = hour.fxTime ?? new Date().toISOString()
    return {
      time: new Date(rawTime).toISOString(),
      temperature: n(hour.temp),
      precipProbability: nullable(hour.pop),
      precipitation: n(hour.precip),
      weatherCode: icon.code,
      icon: icon.icon,
      windSpeed: n(hour.windSpeed),
      humidity: n(hour.humidity),
      apparentTemperature: n(hour.temp),
      isDay: icon.isDay,
    }
  })
  const daily: DayPoint[] = (dayPayload.daily ?? []).map((day) => {
    const icon = qweatherIcon(day.iconDay ?? '', day.textDay ?? '')
    return {
      date: day.fxDate ?? '',
      weatherCode: icon.code,
      icon: icon.icon,
      weatherText: day.textDay || '多云',
      tempMax: n(day.tempMax),
      tempMin: n(day.tempMin),
      precipitationSum: n(day.precip),
      precipProbability: null,
      windSpeedMax: n(day.windSpeedDay),
      sunrise: day.sunrise,
      sunset: day.sunset,
      uvIndexMax: nullable(day.uvIndex) ?? undefined,
    }
  })
  return {
    providerId: 'qweather',
    providerName: '和风天气',
    latitude,
    longitude,
    timezone: zone.timeZone,
    utcOffsetSeconds: zone.offsetSeconds,
    current: {
      temperature: n(now.temp),
      apparentTemperature: n(now.feelsLike || now.temp),
      humidity: n(now.humidity),
      windSpeed: n(now.windSpeed),
      windDirection: n(now.wind360),
      pressure: n(now.pressure),
      precipitation: n(now.precip),
      cloudCover: n(now.cloud),
      visibility: now.vis ? n(now.vis) * 1000 : undefined,
      weatherCode: nowIcon.code,
      weatherText: now.text || '多云',
      icon: nowIcon.icon,
      isDay: nowIcon.isDay,
      observedAt: now.obsTime ? new Date(now.obsTime).toISOString() : new Date().toISOString(),
    },
    hourly,
    daily,
    attribution: ['预报数据和风天气，使用你自己的密钥与专属 Host'],
  }
}

export async function fetchQWeather(latitude: number, longitude: number, apiKey: string, host: string, signal?: AbortSignal): Promise<WeatherBundle> {
  if (!apiKey.trim()) throw new HttpError(401)
  const [nowPayload, hourPayload, dayPayload] = await Promise.all([
    getJson<QwPayload>(qweatherUrl(host, '/v7/weather/now', latitude, longitude, apiKey.trim()), signal),
    getJson<QwPayload>(qweatherUrl(host, '/v7/weather/24h', latitude, longitude, apiKey.trim()), signal),
    getJson<QwPayload>(qweatherUrl(host, '/v7/weather/7d', latitude, longitude, apiKey.trim()), signal),
  ])
  return parseQWeather(nowPayload, hourPayload, dayPayload, latitude, longitude)
}
