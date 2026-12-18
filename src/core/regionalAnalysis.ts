export type RegionId = 'north' | 'central' | 'east' | 'south' | 'southwest' | 'northeast' | 'northwest'

export interface RegionMeta {
  id: RegionId
  name: string
  narrativeName: string
  shortName: string
  center: { lat: number; lon: number; zoom: number }
}

export const REGION_ORDER: RegionId[] = [
  'north',
  'central',
  'east',
  'south',
  'southwest',
  'northeast',
  'northwest',
]

export const REGIONS: Record<RegionId, RegionMeta> = {
  north: {
    id: 'north',
    name: '华北',
    narrativeName: '华北地区（北京、天津一带）',
    shortName: '华北地区',
    center: { lat: 39.5, lon: 116.7, zoom: 6 },
  },
  central: {
    id: 'central',
    name: '中部',
    narrativeName: '中部地区（河南、河北、陕西、湖北一带）',
    shortName: '中部地区',
    center: { lat: 34.2, lon: 112.8, zoom: 5 },
  },
  east: {
    id: 'east',
    name: '华东',
    narrativeName: '华东地区（上海、浙江一带）',
    shortName: '华东地区',
    center: { lat: 31.0, lon: 120.6, zoom: 6 },
  },
  south: {
    id: 'south',
    name: '华南',
    narrativeName: '华南地区（广东、广西一带）',
    shortName: '华南地区',
    center: { lat: 23.3, lon: 111.2, zoom: 5.5 },
  },
  southwest: {
    id: 'southwest',
    name: '西南',
    narrativeName: '西南地区（四川、云南一带）',
    shortName: '西南地区',
    center: { lat: 28.2, lon: 103.4, zoom: 5 },
  },
  northeast: {
    id: 'northeast',
    name: '东北',
    narrativeName: '东北地区（黑龙江、辽宁一带）',
    shortName: '东北地区',
    center: { lat: 44.2, lon: 125.6, zoom: 5 },
  },
  northwest: {
    id: 'northwest',
    name: '西北',
    narrativeName: '西北地区（新疆、甘肃一带）',
    shortName: '西北地区',
    center: { lat: 40.2, lon: 96.5, zoom: 4.5 },
  },
}

export interface AnchorCity {
  id: string
  name: string
  regionId: RegionId
  latitude: number
  longitude: number
}

/** 16 anchors, one Open-Meteo batch, covering the seven regions. */
export const ANCHORS: AnchorCity[] = [
  { id: 'beijing', name: '北京', regionId: 'north', latitude: 39.9042, longitude: 116.4074 },
  { id: 'tianjin', name: '天津', regionId: 'north', latitude: 39.1256, longitude: 117.1902 },
  { id: 'shijiazhuang', name: '石家庄', regionId: 'central', latitude: 38.0428, longitude: 114.5149 },
  { id: 'zhengzhou', name: '郑州', regionId: 'central', latitude: 34.7466, longitude: 113.6254 },
  { id: 'xian', name: '西安', regionId: 'central', latitude: 34.3416, longitude: 108.9398 },
  { id: 'wuhan', name: '武汉', regionId: 'central', latitude: 30.5928, longitude: 114.3055 },
  { id: 'shanghai', name: '上海', regionId: 'east', latitude: 31.2304, longitude: 121.4737 },
  { id: 'hangzhou', name: '杭州', regionId: 'east', latitude: 30.2741, longitude: 120.1551 },
  { id: 'guangzhou', name: '广州', regionId: 'south', latitude: 23.1291, longitude: 113.2644 },
  { id: 'nanning', name: '南宁', regionId: 'south', latitude: 22.817, longitude: 108.3669 },
  { id: 'chengdu', name: '成都', regionId: 'southwest', latitude: 30.5728, longitude: 104.0668 },
  { id: 'kunming', name: '昆明', regionId: 'southwest', latitude: 25.0389, longitude: 102.7183 },
  { id: 'harbin', name: '哈尔滨', regionId: 'northeast', latitude: 45.8038, longitude: 126.5349 },
  { id: 'shenyang', name: '沈阳', regionId: 'northeast', latitude: 41.8057, longitude: 123.4315 },
  { id: 'urumqi', name: '乌鲁木齐', regionId: 'northwest', latitude: 43.8256, longitude: 87.6168 },
  { id: 'lanzhou', name: '兰州', regionId: 'northwest', latitude: 36.0611, longitude: 103.8343 },
]

export interface CityDaily {
  date: string
  tempMin: number | null
  tempMax: number | null
  precipSum: number | null
  precipProb: number | null
  weatherCode: number | null
  snowfall: number | null
}

export interface CitySeries {
  id: string
  name: string
  regionId: RegionId
  latitude: number
  longitude: number
  daily: CityDaily[]
}

export interface PhenomenonTag {
  label: string
  tone: 'cold' | 'snow' | 'rain' | 'sun' | 'calm'
}

export interface RegionOutlook {
  regionId: RegionId
  name: string
  narrativeName: string
  summary: string
  tags: PhenomenonTag[]
  dateBadge: string | null
  tempPill: string | null
  center: { lat: number; lon: number; zoom: number }
}

export interface NationalOutlook {
  headline: string
  summary: string
  regions: RegionOutlook[]
  cities?: CitySeries[]
}

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86])

interface ColdWave {
  start: string
  end: string
  drop: number
  low: number
  high: number
  snow: boolean
}

function mean(values: number[]): number | null {
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function formatTemp(value: number): string {
  const rounded = Math.round(value)
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

export function formatMonthDay(iso: string): string {
  const [, month, day] = iso.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function formatDateSpan(start: string, end: string): string {
  const a = formatMonthDay(start)
  const b = formatMonthDay(end)
  if (start === end) return a
  const [, , endDay] = end.split('-')
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return sameMonth ? `${a}–${Number(endDay)}日` : `${a}–${b}`
}

function regionMinSeries(cities: CitySeries[]): { dates: string[]; mins: (number | null)[] } {
  const dates = cities[0]?.daily.map((day) => day.date) ?? []
  const mins = dates.map((_, index) => {
    const values = cities
      .map((city) => city.daily[index]?.tempMin)
      .filter((value): value is number => value != null && Number.isFinite(value))
    return mean(values)
  })
  return { dates, mins }
}

function detectCold(cities: CitySeries[]): ColdWave | null {
  const { dates, mins } = regionMinSeries(cities)
  if (dates.length < 2) return null
  let best: { i: number; j: number; drop: number } | null = null
  for (let i = 0; i < dates.length; i += 1) {
    for (let j = i + 1; j < dates.length && j - i <= 4; j += 1) {
      const warm = mins[i]
      const cold = mins[j]
      if (warm == null || cold == null) continue
      const drop = warm - cold
      if (drop < 6) continue
      if (!best || drop > best.drop) best = { i, j, drop }
    }
  }
  if (!best) return null
  const startIdx = Math.min(best.i + 1, best.j)
  const endIdx = best.j
  const cityMins: number[] = []
  let snow = false
  for (const city of cities) {
    const slice = city.daily.slice(startIdx, endIdx + 1)
    const lows = slice.map((day) => day.tempMin).filter((value): value is number => value != null)
    if (lows.length) cityMins.push(Math.min(...lows))
    if (
      slice.some(
        (day) =>
          (day.weatherCode != null && SNOW_CODES.has(day.weatherCode)) ||
          (day.snowfall != null && day.snowfall >= 0.2),
      )
    ) {
      snow = true
    }
  }
  if (!cityMins.length) return null
  return {
    start: dates[startIdx],
    end: dates[endIdx],
    drop: best.drop,
    low: Math.min(...cityMins),
    high: Math.max(...cityMins),
    snow,
  }
}

function coldSentence(region: RegionMeta, wave: ColdWave): string {
  const verb = wave.drop >= 8 ? '将有明显降温' : '将有一次降温过程'
  const snow = wave.snow ? '，并伴有降雪' : ''
  const low = formatTemp(wave.low)
  const high = formatTemp(wave.high)
  const temp =
    low === high
      ? `，最低气温可能降至 ${low}℃ 左右`
      : `，最低气温可能降至 ${low}℃ 到 ${high}℃ 左右`
  return `${region.narrativeName}在 ${formatDateSpan(wave.start, wave.end)} ${verb}${snow}${temp}。`
}

interface RainPattern {
  widespread: boolean
  heavy: boolean
  snowWide: boolean
  first: string | null
  last: string | null
}

function detectRain(cities: CitySeries[]): RainPattern {
  const dates = cities[0]?.daily.map((day) => day.date) ?? []
  const wet: string[] = []
  let heavy = false
  let snowCities = 0
  const snowByDay = dates.map(() => 0)
  dates.forEach((date, index) => {
    const sums = cities
      .map((city) => city.daily[index]?.precipSum)
      .filter((value): value is number => value != null)
    const probs = cities
      .map((city) => city.daily[index]?.precipProb)
      .filter((value): value is number => value != null)
    const meanSum = mean(sums) ?? 0
    const meanProb = mean(probs) ?? 0
    const maxSum = sums.length ? Math.max(...sums) : 0
    if (meanSum >= 1 || meanProb >= 50 || maxSum >= 10) wet.push(date)
    if (meanSum >= 15 || maxSum >= 25) heavy = true
    cities.forEach((city) => {
      const day = city.daily[index]
      if (!day) return
      if ((day.weatherCode != null && SNOW_CODES.has(day.weatherCode)) || (day.snowfall != null && day.snowfall >= 0.5)) {
        snowByDay[index] += 1
      }
    })
  })
  snowCities = snowByDay.length ? Math.max(...snowByDay) : 0
  return {
    widespread: wet.length >= 4,
    heavy,
    snowWide: cities.length > 0 && snowCities >= Math.ceil(cities.length / 2),
    first: wet[0] ?? null,
    last: wet.at(-1) ?? null,
  }
}

function rainSentence(region: RegionMeta, rain: RainPattern): string | null {
  if (rain.widespread && rain.heavy) return `${region.shortName}未来一周维持多雨格局，局部有中到大雨。`
  if (rain.widespread) return `${region.shortName}未来一周维持多雨格局。`
  if (rain.heavy) return `${region.shortName}局部时段有中到大雨。`
  return null
}

function hasNumbers(cities: CitySeries[]): boolean {
  return cities.some((city) =>
    city.daily.some((day) => day.tempMin != null || day.tempMax != null || day.precipSum != null),
  )
}

function dryDayCount(cities: CitySeries[]): number {
  const dates = cities[0]?.daily.length ?? 0
  let count = 0
  for (let index = 0; index < dates; index += 1) {
    const sums = cities
      .map((city) => city.daily[index]?.precipSum)
      .filter((value): value is number => value != null)
    const probs = cities
      .map((city) => city.daily[index]?.precipProb)
      .filter((value): value is number => value != null)
    const codes = cities
      .map((city) => city.daily[index]?.weatherCode)
      .filter((value): value is number => value != null)
    const wetCode = codes.some((code) => code >= 51)
    const meanSum = mean(sums) ?? 0
    const meanProb = mean(probs) ?? 0
    if (!wetCode && meanSum < 0.5 && meanProb < 30) count += 1
  }
  return count
}

function weekTempPill(cities: CitySeries[]): string | null {
  const mins = cities.flatMap((city) => city.daily.map((day) => day.tempMin)).filter((value): value is number => value != null)
  const maxs = cities.flatMap((city) => city.daily.map((day) => day.tempMax)).filter((value): value is number => value != null)
  if (!mins.length || !maxs.length) return null
  return `${formatTemp(Math.min(...mins))}° 到 ${formatTemp(Math.max(...maxs))}°`
}

function analyzeRegion(region: RegionMeta, cities: CitySeries[]): RegionOutlook {
  if (!cities.length || !hasNumbers(cities)) {
    return {
      regionId: region.id,
      name: region.name,
      narrativeName: region.narrativeName,
      summary: `${region.shortName}暂时没有足够的预报，稍后再看这一带的天气趋势。`,
      tags: [{ label: '数据不足', tone: 'calm' }],
      dateBadge: null,
      tempPill: null,
      center: region.center,
    }
  }
  const cold = detectCold(cities)
  const rain = detectRain(cities)
  const tags: PhenomenonTag[] = []
  const sentences: string[] = []
  if (cold) {
    sentences.push(coldSentence(region, cold))
    tags.push({ label: cold.drop >= 8 ? '明显降温' : '降温', tone: 'cold' })
    if (cold.snow) tags.push({ label: '降雪', tone: 'snow' })
  } else if (rain.snowWide) {
    sentences.push(`${region.shortName}未来几天有大范围降雪。`)
    tags.push({ label: '大范围降雪', tone: 'snow' })
  }
  const rainText = rainSentence(region, rain)
  if (rainText) {
    sentences.push(rainText)
    tags.push({ label: rain.heavy ? '中到大雨' : '多雨', tone: 'rain' })
  }
  const dry = dryDayCount(cities)
  if (!cold && !rain.widespread && !rain.heavy && !rain.snowWide && dry >= 3) {
    sentences.push(`${region.shortName}未来几天以晴到多云为主，晴天把握较大。`)
    tags.push({ label: '晴好', tone: 'sun' })
  }
  if (!sentences.length) {
    sentences.push(`${region.shortName}未来一周天气变化不大，没有明显的大范围雨雪或强降温。`)
    tags.push({ label: '平稳', tone: 'calm' })
  }
  const dateBadge = cold
    ? formatDateSpan(cold.start, cold.end)
    : rain.first && rain.last && (rain.widespread || rain.heavy)
      ? formatDateSpan(rain.first, rain.last)
      : null
  const tempPill = cold
    ? `${formatTemp(cold.low)}° 到 ${formatTemp(cold.high)}°`
    : weekTempPill(cities)
  return {
    regionId: region.id,
    name: region.name,
    narrativeName: region.narrativeName,
    summary: sentences.join(''),
    tags,
    dateBadge,
    tempPill,
    center: region.center,
  }
}

export function analyzeRegions(cities: CitySeries[]): NationalOutlook {
  const grouped = new Map<RegionId, CitySeries[]>()
  for (const id of REGION_ORDER) grouped.set(id, [])
  for (const city of cities) grouped.get(city.regionId)?.push(city)
  const regions = REGION_ORDER.map((id) => analyzeRegion(REGIONS[id], grouped.get(id) ?? []))
  const ranked = [...regions].sort((a, b) => score(b) - score(a))
  const highlights = ranked
    .filter((region) => region.tags.some((tag) => tag.tone === 'cold' || tag.tone === 'rain' || tag.tone === 'snow'))
    .slice(0, 3)
    .map((region) => region.summary)
  const anyNumbers = regions.some((region) => !region.tags.some((tag) => tag.label === '数据不足'))
  const summary = highlights.length
    ? highlights.join('')
    : anyNumbers
      ? '未来一周全国大部天气变化相对温和，没有明显的大范围寒潮或强降水过程。'
      : '暂时没有足够的区域预报数据。'
  return {
    headline: '全国重点形势',
    summary,
    regions,
  }
}

function score(region: RegionOutlook): number {
  return region.tags.reduce((total, tag) => {
    if (tag.tone === 'cold') return total + 5
    if (tag.tone === 'snow') return total + 4
    if (tag.tone === 'rain') return total + 3
    return total
  }, 0)
}

export function countAnchors(): number {
  return ANCHORS.length
}
