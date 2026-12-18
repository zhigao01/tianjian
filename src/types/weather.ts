export type ProviderId = 'open-meteo' | 'met-norway' | 'openweather' | 'weatherapi' | 'qweather'

export type Units = 'metric' | 'imperial'

export type IconKey =
  | 'clear-day'
  | 'clear-night'
  | 'partly-day'
  | 'partly-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'snow'
  | 'sleet'
  | 'thunder'
  | 'wind'

export type PlacePrecision = 'village' | 'township' | 'county' | 'city' | 'coordinate'

export interface Place {
  name: string
  /** Province · city · county · township, used as the subtitle. */
  admin?: string
  country?: string
  latitude: number
  longitude: number
  precision?: PlacePrecision
}

export interface CurrentConditions {
  temperature: number
  apparentTemperature: number
  humidity: number
  windSpeed: number
  windDirection: number
  windGust?: number
  pressure: number
  precipitation: number
  cloudCover: number
  visibility?: number
  weatherCode: number
  weatherText: string
  icon: IconKey
  isDay: boolean
  observedAt: string
}

export interface HourPoint {
  time: string
  temperature: number
  precipProbability: number | null
  precipitation: number
  weatherCode: number
  icon: IconKey
  windSpeed: number
  humidity: number
  apparentTemperature: number
  isDay: boolean
  cloudCover?: number | null
}

export interface DayPoint {
  date: string
  weatherCode: number
  icon: IconKey
  weatherText: string
  tempMax: number
  tempMin: number
  precipitationSum: number
  precipProbability: number | null
  windSpeedMax: number
  sunrise?: string
  sunset?: string
  uvIndexMax?: number
}

export interface AirQuality {
  usAqi: number
  europeanAqi: number | null
  pm25: number | null
  pm10: number | null
  time: string
}

export interface WeatherBundle {
  providerId: ProviderId
  providerName: string
  modelId?: string
  modelName?: string
  latitude: number
  longitude: number
  timezone: string
  utcOffsetSeconds: number
  current: CurrentConditions
  hourly: HourPoint[]
  daily: DayPoint[]
  attribution: string[]
  fellBack?: boolean
  fallbackReason?: string
}

export interface ApiKeys {
  owm: string
  weatherapi: string
  qweather: string
  qweatherHost: string
  amap?: string
}
