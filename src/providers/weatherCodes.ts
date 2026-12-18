import type { IconKey } from '@/types/weather'

export function wmoText(code: number): string {
  const table: Record<number, string> = {
    0: '晴',
    1: '大部晴朗',
    2: '多云',
    3: '阴',
    45: '雾',
    48: '雾凇',
    51: '小毛毛雨',
    53: '毛毛雨',
    55: '浓毛毛雨',
    56: '冻毛毛雨',
    57: '强冻毛毛雨',
    61: '小雨',
    63: '中雨',
    65: '大雨',
    66: '冻雨',
    67: '强冻雨',
    71: '小雪',
    73: '中雪',
    75: '大雪',
    77: '雪粒',
    80: '小阵雨',
    81: '阵雨',
    82: '强阵雨',
    85: '小阵雪',
    86: '阵雪',
    95: '雷暴',
    96: '雷暴伴冰雹',
    99: '强雷暴伴冰雹',
  }
  return table[code] ?? '天气变化'
}

export function wmoIcon(code: number, isDay: boolean): IconKey {
  if (code === 0) return isDay ? 'clear-day' : 'clear-night'
  if (code === 1 || code === 2) return isDay ? 'partly-day' : 'partly-night'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code === 51 || code === 53 || code === 56) return 'drizzle'
  if (code === 55 || code === 57) return 'rain'
  if (code === 61) return 'drizzle'
  if (code === 63 || code === 80 || code === 81) return 'rain'
  if (code === 65 || code === 82) return 'heavy-rain'
  if (code === 66 || code === 67) return 'sleet'
  if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'thunder'
  return 'cloudy'
}

export interface SymbolDesc {
  icon: IconKey
  text: string
  code: number
  isDay: boolean
}

export function describeMetSymbol(symbol: string): SymbolDesc {
  const night = symbol.includes('night')
  const base = symbol.replace(/_(day|night|polartwilight)$/, '')
  const isDay = !night
  const pick = (icon: IconKey, text: string, code: number): SymbolDesc => {
    let resolved = icon
    if (!isDay && icon === 'clear-day') resolved = 'clear-night'
    if (!isDay && icon === 'partly-day') resolved = 'partly-night'
    return { icon: resolved, text, code, isDay }
  }
  if (base.includes('thunder')) return pick('thunder', '雷暴', 95)
  if (base.includes('sleet')) return pick('sleet', '雨夹雪', 67)
  if (base.includes('heavysnow') || base === 'snow') return pick('snow', base.includes('heavy') ? '大雪' : '雪', base.includes('heavy') ? 75 : 73)
  if (base.includes('lightsnow') || base.includes('snow')) return pick('snow', '小雪', 71)
  if (base.includes('heavyrain')) return pick('heavy-rain', '大雨', 65)
  if (base.includes('lightrain') || base.includes('drizzle')) return pick('drizzle', '小雨', 61)
  if (base.includes('rain')) return pick('rain', '雨', 63)
  if (base.includes('fog')) return pick('fog', '雾', 45)
  if (base === 'clearsky') return pick('clear-day', '晴', 0)
  if (base === 'fair') return pick('partly-day', '大部晴朗', 1)
  if (base === 'partlycloudy') return pick('partly-day', '多云', 2)
  if (base === 'cloudy') return pick('cloudy', '阴', 3)
  return pick('cloudy', '多云', 2)
}

export function owmIcon(weatherId: number, iconCode?: string): { icon: IconKey; text: string; code: number; isDay: boolean } {
  const isDay = !iconCode || iconCode.endsWith('d')
  let code = 2
  let text = '多云'
  let icon: IconKey = isDay ? 'partly-day' : 'partly-night'
  if (weatherId >= 200 && weatherId < 300) {
    code = 95
    text = '雷暴'
    icon = 'thunder'
  } else if (weatherId >= 300 && weatherId < 400) {
    code = 51
    text = '毛毛雨'
    icon = 'drizzle'
  } else if (weatherId === 511) {
    code = 66
    text = '冻雨'
    icon = 'sleet'
  } else if (weatherId === 502 || weatherId === 503 || weatherId === 504 || (weatherId >= 522 && weatherId < 600)) {
    code = 65
    text = '大雨'
    icon = 'heavy-rain'
  } else if (weatherId >= 500 && weatherId < 600) {
    code = weatherId === 500 || weatherId === 520 ? 61 : 63
    text = weatherId === 500 || weatherId === 520 ? '小雨' : '雨'
    icon = weatherId === 500 || weatherId === 520 ? 'drizzle' : 'rain'
  } else if (weatherId >= 600 && weatherId < 700) {
    code = 73
    text = '雪'
    icon = 'snow'
  } else if (weatherId >= 700 && weatherId < 800) {
    code = 45
    text = '雾'
    icon = 'fog'
  } else if (weatherId === 800) {
    code = 0
    text = '晴'
    icon = isDay ? 'clear-day' : 'clear-night'
  } else if (weatherId === 801 || weatherId === 802) {
    code = 2
    text = '多云'
    icon = isDay ? 'partly-day' : 'partly-night'
  } else if (weatherId >= 803) {
    code = 3
    text = '阴'
    icon = 'cloudy'
  }
  return { icon, text, code, isDay }
}

export function qweatherIcon(iconCode: string, text: string): { icon: IconKey; code: number; isDay: boolean } {
  const num = Number.parseInt(iconCode, 10)
  const isDay = num < 150 || num >= 900
  if (Number.isNaN(num)) return { icon: 'cloudy', code: 3, isDay: true }
  if (num === 100 || num === 150) return { icon: isDay ? 'clear-day' : 'clear-night', code: 0, isDay }
  if (num === 102 || num === 103 || num === 152 || num === 153) return { icon: isDay ? 'partly-day' : 'partly-night', code: 2, isDay }
  if (num === 101 || num === 104 || num === 151 || num === 154) return { icon: 'cloudy', code: 3, isDay }
  if (num >= 300 && num < 400) return { icon: num === 302 || num === 303 || num === 304 ? 'thunder' : 'rain', code: num === 302 ? 95 : 63, isDay }
  if (num === 305 || num === 309) return { icon: 'drizzle', code: 61, isDay }
  if (num === 306 || num === 314) return { icon: 'rain', code: 63, isDay }
  if (num >= 307 && num <= 318) return { icon: num >= 313 ? 'sleet' : 'heavy-rain', code: num >= 313 ? 67 : 65, isDay }
  if (num >= 400 && num < 500) return { icon: num === 404 || num === 405 || num === 406 ? 'sleet' : 'snow', code: 73, isDay }
  if (num >= 500 && num < 900) return { icon: 'fog', code: 45, isDay }
  if (text.includes('雪')) return { icon: 'snow', code: 73, isDay }
  if (text.includes('雨')) return { icon: 'rain', code: 63, isDay }
  return { icon: 'cloudy', code: 2, isDay }
}

export function weatherApiIcon(code: number, isDay: boolean): { icon: IconKey; code: number } {
  if (code === 1000) return { icon: isDay ? 'clear-day' : 'clear-night', code: 0 }
  if (code === 1003) return { icon: isDay ? 'partly-day' : 'partly-night', code: 2 }
  if (code === 1006 || code === 1009) return { icon: 'cloudy', code: 3 }
  if (code === 1030 || code === 1135 || code === 1147) return { icon: 'fog', code: 45 }
  if (code === 1087 || code === 1273 || code === 1276 || code === 1279 || code === 1282) return { icon: 'thunder', code: 95 }
  if ([1069, 1072, 1168, 1171, 1204, 1207, 1237, 1249, 1252, 1261, 1264].includes(code)) return { icon: 'sleet', code: 67 }
  if ([1066, 1114, 1117, 1210, 1213, 1216, 1219, 1222, 1225, 1255, 1258].includes(code)) {
    return { icon: 'snow', code: 73 }
  }
  if ([1186, 1189, 1192, 1195, 1243, 1246].includes(code)) return { icon: 'heavy-rain', code: 65 }
  if ([1150, 1153, 1180, 1183, 1240].includes(code)) return { icon: 'drizzle', code: 61 }
  if ([1063, 1186, 1189, 1192, 1195, 1198, 1201, 1240, 1243, 1246].includes(code) || (code >= 1180 && code <= 1201)) {
    return { icon: 'rain', code: 63 }
  }
  return { icon: 'cloudy', code: 2 }
}
