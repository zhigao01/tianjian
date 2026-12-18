import { ANCHORS, type AnchorCity, type CityDaily, type CitySeries } from '@/core/regionalAnalysis'
import { consensusCode, type ModelDayValue, type RawModelDay } from '@/core/modelWeek'
import { placeFromOpenMeteo } from '@/geo/placeFormat'
import type { AirQuality, DayPoint, HourPoint, Place, WeatherBundle } from '@/types/weather'
import { getJson } from '@/lib/http'
import { COMPARE_MODELS, modelLabel } from './models'
import { wmoIcon, wmoText } from './weatherCodes'

const CURRENT =
  'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility'
const HOURLY =
  'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,relative_humidity_2m,apparent_temperature,is_day,cloud_cover'
const DAILY =
  'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset,uv_index_max'

type Dict = Record<string, unknown>

function asRecord(value: unknown): Dict {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Dict
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function series(bucket: Dict, key: string, model?: string): unknown[] {
  if (model) {
    const suffixed = bucket[`${key}_${model}`]
    if (Array.isArray(suffixed)) return suffixed
  }
  const plain = bucket[key]
  return Array.isArray(plain) ? plain : []
}

function at(list: unknown[], index: number): number | null {
  return num(list[index])
}

function mean(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value != null)
  if (!present.length) return null
  return present.reduce((sum, value) => sum + value, 0) / present.length
}

export function localTimeToIso(local: string, offsetSeconds: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local)
  if (!match) return new Date(local).toISOString()
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - offsetSeconds * 1000).toISOString()
}

export function openMeteoForecastUrl(latitude: number, longitude: number, model = 'best_match'): string {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: CURRENT,
    hourly: HOURLY,
    daily: DAILY,
    timezone: 'auto',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
  })
  if (model && model !== 'best_match') params.set('models', model)
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

export function modelComparisonUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: 'temperature_2m,precipitation,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
    models: COMPARE_MODELS.map((model) => model.id).join(','),
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

export function regionalBatchUrl(anchors: AnchorCity[] = ANCHORS): string {
  const params = new URLSearchParams({
    latitude: anchors.map((city) => city.latitude).join(','),
    longitude: anchors.map((city) => city.longitude).join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,snowfall_sum',
    timezone: 'Asia/Shanghai',
    forecast_days: '7',
    models: COMPARE_MODELS.map((model) => model.id).join(','),
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

export function airQualityUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'us_aqi,european_aqi,pm2_5,pm10',
    timezone: 'auto',
  })
  return `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`
}

export function geocodeUrl(name: string): string {
  const params = new URLSearchParams({ name, language: 'zh', count: '8' })
  return `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`
}

function assertOk(payload: Dict): void {
  if (payload.error === true) throw new Error(String(payload.reason ?? 'Open-Meteo 暂时没有返回预报'))
}

export function parseOpenMeteoForecast(payload: unknown, model = 'best_match'): WeatherBundle {
  const data = asRecord(payload)
  assertOk(data)
  const offset = num(data.utc_offset_seconds) ?? 0
  const timezone = String(data.timezone ?? 'auto')
  const current = asRecord(data.current)
  const hourly = asRecord(data.hourly)
  const daily = asRecord(data.daily)
  const code = num(current.weather_code) ?? 0
  const isDay = num(current.is_day) !== 0
  const hourTimes = series(hourly, 'time', model).map(String)
  const hourTemp = series(hourly, 'temperature_2m', model)
  const hourPop = series(hourly, 'precipitation_probability', model)
  const hourPrecip = series(hourly, 'precipitation', model)
  const hourCode = series(hourly, 'weather_code', model)
  const hourWind = series(hourly, 'wind_speed_10m', model)
  const hourHumidity = series(hourly, 'relative_humidity_2m', model)
  const hourApparent = series(hourly, 'apparent_temperature', model)
  const hourDay = series(hourly, 'is_day', model)
  const hourCloud = series(hourly, 'cloud_cover', model)
  const hours: HourPoint[] = hourTimes.map((time, index) => {
    const hourCodeValue = at(hourCode, index) ?? 0
    const hourIsDay = at(hourDay, index) !== 0
    return {
      time: localTimeToIso(time, offset),
      temperature: at(hourTemp, index) ?? 0,
      precipProbability: at(hourPop, index),
      precipitation: at(hourPrecip, index) ?? 0,
      weatherCode: hourCodeValue,
      icon: wmoIcon(hourCodeValue, hourIsDay),
      windSpeed: at(hourWind, index) ?? 0,
      humidity: at(hourHumidity, index) ?? 0,
      apparentTemperature: at(hourApparent, index) ?? at(hourTemp, index) ?? 0,
      isDay: hourIsDay,
      cloudCover: at(hourCloud, index),
    }
  })
  const dates = series(daily, 'time', model).map(String)
  const days: DayPoint[] = dates.map((date, index) => {
    const dayCode = at(series(daily, 'weather_code', model), index) ?? 0
    return {
      date,
      weatherCode: dayCode,
      icon: wmoIcon(dayCode, true),
      weatherText: wmoText(dayCode),
      tempMax: at(series(daily, 'temperature_2m_max', model), index) ?? 0,
      tempMin: at(series(daily, 'temperature_2m_min', model), index) ?? 0,
      precipitationSum: at(series(daily, 'precipitation_sum', model), index) ?? 0,
      precipProbability: at(series(daily, 'precipitation_probability_max', model), index),
      windSpeedMax: at(series(daily, 'wind_speed_10m_max', model), index) ?? 0,
      sunrise: stringAt(series(daily, 'sunrise', model), index, offset),
      sunset: stringAt(series(daily, 'sunset', model), index, offset),
      uvIndexMax: at(series(daily, 'uv_index_max', model), index) ?? undefined,
    }
  })
  const observed = String(current.time ?? hourTimes[0] ?? new Date().toISOString())
  return {
    providerId: 'open-meteo',
    providerName: 'Open-Meteo',
    modelId: model,
    modelName: modelLabel(model),
    latitude: num(data.latitude) ?? 0,
    longitude: num(data.longitude) ?? 0,
    timezone,
    utcOffsetSeconds: offset,
    current: {
      temperature: num(current.temperature_2m) ?? hours[0]?.temperature ?? 0,
      apparentTemperature: num(current.apparent_temperature) ?? num(current.temperature_2m) ?? 0,
      humidity: num(current.relative_humidity_2m) ?? 0,
      windSpeed: num(current.wind_speed_10m) ?? 0,
      windDirection: num(current.wind_direction_10m) ?? 0,
      windGust: num(current.wind_gusts_10m) ?? undefined,
      pressure: num(current.pressure_msl) ?? 0,
      precipitation: num(current.precipitation) ?? 0,
      cloudCover: num(current.cloud_cover) ?? 0,
      visibility: num(current.visibility) ?? undefined,
      weatherCode: code,
      weatherText: wmoText(code),
      icon: wmoIcon(code, isDay),
      isDay,
      observedAt: observed.includes('T') && !observed.endsWith('Z') ? localTimeToIso(observed, offset) : observed,
    },
    hourly: hours,
    daily: days,
    attribution: ['预报数据 Open-Meteo.com（CC BY 4.0）'],
  }
}

function stringAt(list: unknown[], index: number, offset: number): string | undefined {
  const value = list[index]
  if (typeof value !== 'string' || !value) return undefined
  if (value.includes('T')) return localTimeToIso(value, offset)
  return value
}

export interface ModelHourSample {
  temperature: number | null
  precipitation: number | null
  precipProbability: number | null
}

export interface ModelHour {
  time: string
  models: Record<string, ModelHourSample>
}

export interface ModelComparisonRaw {
  timezone: string
  utcOffsetSeconds: number
  days: RawModelDay[]
  nowTemp: Record<string, number | null>
  hours: ModelHour[]
}

export function parseModelComparison(payload: unknown, modelIds: string[] = COMPARE_MODELS.map((model) => model.id)): ModelComparisonRaw {
  const data = asRecord(payload)
  assertOk(data)
  const offset = num(data.utc_offset_seconds) ?? 0
  const hourly = asRecord(data.hourly)
  const daily = asRecord(data.daily)
  const times = series(hourly, 'time').map(String)
  const dates = series(daily, 'time').map(String)
  let bestIndex = 0
  let bestDelta = Number.POSITIVE_INFINITY
  const now = Date.now()
  times.forEach((time, index) => {
    const delta = Math.abs(new Date(localTimeToIso(time, offset)).getTime() - now)
    if (delta < bestDelta) {
      bestDelta = delta
      bestIndex = index
    }
  })
  const nowTemp: Record<string, number | null> = {}
  const days: RawModelDay[] = dates.map((date, index) => {
    const models: Record<string, ModelDayValue> = {}
    for (const id of modelIds) {
      models[id] = {
        tempMin: at(series(daily, 'temperature_2m_min', id), index),
        tempMax: at(series(daily, 'temperature_2m_max', id), index),
        precipSum: at(series(daily, 'precipitation_sum', id), index),
        precipProb: at(series(daily, 'precipitation_probability_max', id), index),
        weatherCode: at(series(daily, 'weather_code', id), index),
      }
    }
    return { date, models }
  })
  for (const id of modelIds) nowTemp[id] = at(series(hourly, 'temperature_2m', id), bestIndex)
  const hours: ModelHour[] = times.map((time, index) => {
    const models: Record<string, ModelHourSample> = {}
    for (const id of modelIds) {
      models[id] = {
        temperature: at(series(hourly, 'temperature_2m', id), index),
        precipitation: at(series(hourly, 'precipitation', id), index),
        precipProbability: at(series(hourly, 'precipitation_probability', id), index),
      }
    }
    return { time: localTimeToIso(time, offset), models }
  })
  return {
    timezone: String(data.timezone ?? 'Asia/Shanghai'),
    utcOffsetSeconds: offset,
    days,
    nowTemp,
    hours,
  }
}

export function parseRegionalBatch(payload: unknown, anchors: AnchorCity[] = ANCHORS): CitySeries[] {
  const list = Array.isArray(payload) ? payload : [payload]
  return anchors.map((anchor, index) => {
    const daily = asRecord(asRecord(list[index]).daily)
    const dates = series(daily, 'time').map(String)
    const modelIds = COMPARE_MODELS.map((model) => model.id)
    const days: CityDaily[] = dates.map((date, dayIndex) => {
      const rows = modelIds.map((id) => ({
        tempMin: at(series(daily, 'temperature_2m_min', id), dayIndex),
        tempMax: at(series(daily, 'temperature_2m_max', id), dayIndex),
        precipSum: at(series(daily, 'precipitation_sum', id), dayIndex),
        precipProb: at(series(daily, 'precipitation_probability_max', id), dayIndex),
        weatherCode: at(series(daily, 'weather_code', id), dayIndex),
        snowfall: at(series(daily, 'snowfall_sum', id), dayIndex),
      }))
      return {
        date,
        tempMin: mean(rows.map((row) => row.tempMin)),
        tempMax: mean(rows.map((row) => row.tempMax)),
        precipSum: mean(rows.map((row) => row.precipSum)),
        precipProb: mean(rows.map((row) => row.precipProb)),
        weatherCode: consensusCode(rows.map((row) => row.weatherCode)),
        snowfall: mean(rows.map((row) => row.snowfall)),
      }
    })
    return {
      id: anchor.id,
      name: anchor.name,
      regionId: anchor.regionId,
      latitude: anchor.latitude,
      longitude: anchor.longitude,
      daily: days,
    }
  })
}

export function parseAirQuality(payload: unknown): AirQuality | null {
  const current = asRecord(asRecord(payload).current)
  const usAqi = num(current.us_aqi)
  if (usAqi == null) return null
  return {
    usAqi,
    europeanAqi: num(current.european_aqi),
    pm25: num(current.pm2_5),
    pm10: num(current.pm10),
    time: String(current.time ?? ''),
  }
}

export function parseGeocoding(payload: unknown): Place[] {
  const results = asRecord(payload).results
  if (!Array.isArray(results)) return []
  return results
    .map((row) => {
      const item = asRecord(row)
      return placeFromOpenMeteo({
        name: item.name ? String(item.name) : undefined,
        country: item.country ? String(item.country) : undefined,
        admin1: item.admin1 ? String(item.admin1) : undefined,
        admin2: item.admin2 ? String(item.admin2) : undefined,
        admin3: item.admin3 ? String(item.admin3) : undefined,
        admin4: item.admin4 ? String(item.admin4) : undefined,
        feature_code: item.feature_code ? String(item.feature_code) : undefined,
        latitude: num(item.latitude) ?? Number.NaN,
        longitude: num(item.longitude) ?? Number.NaN,
      })
    })
    .filter((place) => place.name && place.precision !== 'coordinate' && Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
}

export interface CloudGridPoint {
  id: string
  name: string
  regionId: string | null
  latitude: number
  longitude: number
}

export interface CloudHour {
  time: string
  cloud: number
  low: number
  mid: number
  high: number
  windSpeed: number
  windDirection: number
  precip: number
  weatherCode: number
}

export interface CloudSite {
  id: string
  name: string
  regionId: string | null
  latitude: number
  longitude: number
  current: {
    temperature: number | null
    humidity: number | null
    pressure: number | null
    cloud: number | null
    windSpeed: number | null
    windDirection: number | null
  }
  hours: CloudHour[]
}

export function cloudGridUrl(points: Array<{ latitude: number; longitude: number }>): string {
  const params = new URLSearchParams({
    latitude: points.map((point) => point.latitude).join(','),
    longitude: points.map((point) => point.longitude).join(','),
    hourly: 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,precipitation,weather_code',
    current: 'temperature_2m,relative_humidity_2m,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m',
    timezone: 'Asia/Shanghai',
    forecast_days: '2',
    wind_speed_unit: 'kmh',
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

export function parseCloudGrid(payload: unknown, points: CloudGridPoint[]): CloudSite[] {
  const list = Array.isArray(payload) ? payload : [payload]
  return points.map((point, index) => {
    const data = asRecord(list[index])
    const offset = num(data.utc_offset_seconds) ?? 8 * 3600
    const hourly = asRecord(data.hourly)
    const current = asRecord(data.current)
    const times = series(hourly, 'time').map(String)
    const hours: CloudHour[] = times.map((time, hourIndex) => ({
      time: localTimeToIso(time, offset),
      cloud: at(series(hourly, 'cloud_cover'), hourIndex) ?? 0,
      low: at(series(hourly, 'cloud_cover_low'), hourIndex) ?? 0,
      mid: at(series(hourly, 'cloud_cover_mid'), hourIndex) ?? 0,
      high: at(series(hourly, 'cloud_cover_high'), hourIndex) ?? 0,
      windSpeed: at(series(hourly, 'wind_speed_10m'), hourIndex) ?? 0,
      windDirection: at(series(hourly, 'wind_direction_10m'), hourIndex) ?? 0,
      precip: at(series(hourly, 'precipitation'), hourIndex) ?? 0,
      weatherCode: at(series(hourly, 'weather_code'), hourIndex) ?? 0,
    }))
    return {
      ...point,
      current: {
        temperature: num(current.temperature_2m),
        humidity: num(current.relative_humidity_2m),
        pressure: num(current.pressure_msl),
        cloud: num(current.cloud_cover),
        windSpeed: num(current.wind_speed_10m),
        windDirection: num(current.wind_direction_10m),
      },
      hours,
    }
  })
}

export async function fetchCloudGrid(points: CloudGridPoint[], signal?: AbortSignal): Promise<CloudSite[]> {
  if (!points.length) return []
  const payload = await getJson<unknown>(cloudGridUrl(points), signal, 20_000)
  return parseCloudGrid(payload, points)
}

export async function fetchOpenMeteo(latitude: number, longitude: number, model: string, signal?: AbortSignal): Promise<WeatherBundle> {
  const payload = await getJson<unknown>(openMeteoForecastUrl(latitude, longitude, model), signal)
  return parseOpenMeteoForecast(payload, model)
}

export async function fetchModelComparison(latitude: number, longitude: number, signal?: AbortSignal): Promise<ModelComparisonRaw> {
  const payload = await getJson<unknown>(modelComparisonUrl(latitude, longitude), signal)
  return parseModelComparison(payload)
}

export async function fetchRegionalSeries(signal?: AbortSignal): Promise<CitySeries[]> {
  const payload = await getJson<unknown>(regionalBatchUrl(), signal, 20_000)
  return parseRegionalBatch(payload)
}

export async function fetchAirQuality(latitude: number, longitude: number, signal?: AbortSignal): Promise<AirQuality | null> {
  const payload = await getJson<unknown>(airQualityUrl(latitude, longitude), signal)
  return parseAirQuality(payload)
}

export async function fetchGeocode(name: string, signal?: AbortSignal): Promise<Place[]> {
  const payload = await getJson<unknown>(geocodeUrl(name), signal)
  return parseGeocoding(payload)
}
