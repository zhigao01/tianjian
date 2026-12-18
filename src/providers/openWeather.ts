import type { DayPoint, HourPoint, WeatherBundle } from '@/types/weather'
import { getJson, HttpError } from '@/lib/http'
import { owmIcon, wmoText } from './weatherCodes'

interface OwmWeather {
  dt: number
  main: { temp: number; feels_like: number; humidity: number; pressure: number }
  wind?: { speed?: number; deg?: number; gust?: number }
  weather?: Array<{ id: number; description?: string; icon?: string }>
  clouds?: { all?: number }
  visibility?: number
  rain?: { '1h'?: number; '3h'?: number }
  pop?: number
  timezone?: number
}

interface OwmForecast {
  city?: { timezone?: number }
  list?: OwmWeather[]
}

export function openWeatherCurrentUrl(latitude: number, longitude: number, apiKey: string): string {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    appid: apiKey,
    units: 'metric',
    lang: 'zh_cn',
  })
  return `https://api.openweathermap.org/data/2.5/weather?${params.toString()}`
}

export function openWeatherForecastUrl(latitude: number, longitude: number, apiKey: string): string {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    appid: apiKey,
    units: 'metric',
    lang: 'zh_cn',
  })
  return `https://api.openweathermap.org/data/2.5/forecast?${params.toString()}`
}

function zoneOf(offsetSeconds: number): string {
  if (offsetSeconds === 8 * 3600) return 'Asia/Shanghai'
  if (offsetSeconds === 9 * 3600) return 'Asia/Tokyo'
  return 'UTC'
}

function localDate(epoch: number, offsetSeconds: number): string {
  return new Date((epoch + offsetSeconds) * 1000).toISOString().slice(0, 10)
}

export function parseOpenWeather(current: OwmWeather, forecast: OwmForecast, latitude: number, longitude: number): WeatherBundle {
  const offset = forecast.city?.timezone ?? current.timezone ?? 0
  const weather = current.weather?.[0]
  const desc = owmIcon(weather?.id ?? 800, weather?.icon)
  const text = weather?.description || desc.text
  const hourly: HourPoint[] = (forecast.list ?? []).map((item) => {
    const itemWeather = item.weather?.[0]
    const itemDesc = owmIcon(itemWeather?.id ?? 800, itemWeather?.icon)
    return {
      time: new Date(item.dt * 1000).toISOString(),
      temperature: item.main.temp,
      precipProbability: item.pop == null ? null : Math.round(item.pop * 100),
      precipitation: item.rain?.['3h'] ?? item.rain?.['1h'] ?? 0,
      weatherCode: itemDesc.code,
      icon: itemDesc.icon,
      windSpeed: (item.wind?.speed ?? 0) * 3.6,
      humidity: item.main.humidity,
      apparentTemperature: item.main.feels_like,
      isDay: itemDesc.isDay,
    }
  })
  const groups = new Map<string, HourPoint[]>()
  for (const hour of hourly) {
    const key = localDate(Math.floor(new Date(hour.time).getTime() / 1000), offset)
    const list = groups.get(key) ?? []
    list.push(hour)
    groups.set(key, list)
  }
  const daily: DayPoint[] = [...groups.entries()].slice(0, 5).map(([date, hours]) => {
    const midday = hours[Math.floor(hours.length / 2)] ?? hours[0]
    return {
      date,
      weatherCode: midday.weatherCode,
      icon: midday.icon,
      weatherText: wmoText(midday.weatherCode),
      tempMax: Math.max(...hours.map((hour) => hour.temperature)),
      tempMin: Math.min(...hours.map((hour) => hour.temperature)),
      precipitationSum: hours.reduce((sum, hour) => sum + hour.precipitation, 0),
      precipProbability: Math.max(...hours.map((hour) => hour.precipProbability ?? 0)),
      windSpeedMax: Math.max(...hours.map((hour) => hour.windSpeed)),
    }
  })
  return {
    providerId: 'openweather',
    providerName: 'OpenWeather',
    latitude,
    longitude,
    timezone: zoneOf(offset),
    utcOffsetSeconds: offset,
    current: {
      temperature: current.main.temp,
      apparentTemperature: current.main.feels_like,
      humidity: current.main.humidity,
      windSpeed: (current.wind?.speed ?? 0) * 3.6,
      windDirection: current.wind?.deg ?? 0,
      windGust: current.wind?.gust != null ? current.wind.gust * 3.6 : undefined,
      pressure: current.main.pressure,
      precipitation: current.rain?.['1h'] ?? 0,
      cloudCover: current.clouds?.all ?? 0,
      visibility: current.visibility,
      weatherCode: desc.code,
      weatherText: text,
      icon: desc.icon,
      isDay: desc.isDay,
      observedAt: new Date(current.dt * 1000).toISOString(),
    },
    hourly,
    daily,
    attribution: ['当前与 5 天预报 OpenWeather'],
  }
}

export async function fetchOpenWeather(latitude: number, longitude: number, apiKey: string, signal?: AbortSignal): Promise<WeatherBundle> {
  if (!apiKey.trim()) throw new HttpError(401)
  const [current, forecast] = await Promise.all([
    getJson<OwmWeather>(openWeatherCurrentUrl(latitude, longitude, apiKey.trim()), signal),
    getJson<OwmForecast>(openWeatherForecastUrl(latitude, longitude, apiKey.trim()), signal),
  ])
  return parseOpenWeather(current, forecast, latitude, longitude)
}
