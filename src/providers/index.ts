import type { ApiKeys, ProviderId, WeatherBundle } from '@/types/weather'
import { fetchMetNorway } from './metNorway'
import { fetchOpenMeteo } from './openMeteo'
import { fetchOpenWeather } from './openWeather'
import { fetchQWeather } from './qweather'
import { fetchWeatherApi } from './weatherApi'

export interface ForecastRequest {
  providerId: ProviderId
  model: string
  latitude: number
  longitude: number
  keys: ApiKeys
  signal?: AbortSignal
}

function missingKey(input: ForecastRequest): string | null {
  if (input.providerId === 'openweather' && !input.keys.owm.trim()) return '还没有 OpenWeatherMap 密钥，已改用 Open-Meteo'
  if (input.providerId === 'weatherapi' && !input.keys.weatherapi.trim()) return '还没有 WeatherAPI 密钥，已改用 Open-Meteo'
  if (input.providerId === 'qweather' && (!input.keys.qweather.trim() || !input.keys.qweatherHost.trim())) {
    return '还没有和风天气密钥或专属 Host，已改用 Open-Meteo'
  }
  return null
}

async function fetchSelected(input: ForecastRequest): Promise<WeatherBundle> {
  const { providerId, latitude, longitude, model, keys, signal } = input
  if (providerId === 'met-norway') return fetchMetNorway(latitude, longitude, signal)
  if (providerId === 'openweather') return fetchOpenWeather(latitude, longitude, keys.owm, signal)
  if (providerId === 'weatherapi') return fetchWeatherApi(latitude, longitude, keys.weatherapi, signal)
  if (providerId === 'qweather') return fetchQWeather(latitude, longitude, keys.qweather, keys.qweatherHost, signal)
  return fetchOpenMeteo(latitude, longitude, model, signal)
}

export async function loadForecast(input: ForecastRequest): Promise<WeatherBundle> {
  const missing = missingKey(input)
  if (input.providerId !== 'open-meteo' && missing) {
    const bundle = await fetchOpenMeteo(input.latitude, input.longitude, input.model, input.signal)
    bundle.fellBack = true
    bundle.fallbackReason = missing
    return bundle
  }
  try {
    return await fetchSelected(input)
  } catch (error) {
    if (input.providerId === 'open-meteo') throw error
    const bundle = await fetchOpenMeteo(input.latitude, input.longitude, input.model, input.signal)
    const status = typeof error === 'object' && error && 'status' in error ? Number((error as { status: number }).status) : 0
    bundle.fellBack = true
    bundle.fallbackReason =
      status === 401 || status === 403 ? '密钥无效或没有权限，已改用 Open-Meteo' : status === 429 ? '请求过于频繁，已改用 Open-Meteo' : '这个数据源暂时不可用，已改用 Open-Meteo'
    return bundle
  }
}

export { fetchAirQuality, fetchCloudGrid, fetchGeocode, fetchModelComparison, fetchRegionalSeries } from './openMeteo'
