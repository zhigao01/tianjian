import { CHART_MODELS } from '@/core/modelEnsemble'
import { REGIONS, type RegionId } from '@/core/regionalAnalysis'

export type Confidence = '高' | '中' | '低'

export interface BriefingBlock {
  title: string
  body: string
}

export interface WeatherBriefing {
  scope: 'local' | 'national'
  confidence: Confidence
  confidenceNote: string
  headline: string
  blocks: BriefingBlock[]
  tags: string[]
}

export interface LocalHourInput {
  time: string
  temperature: number
  precipProbability: number | null
  precipitation: number
  cloudCover?: number | null
  windSpeed?: number
}

export interface LocalEnsembleHour {
  time: string
  byModel: Record<string, number | null>
  met: number | null
  mean: number | null
  spread: number | null
}

export interface LocalAnalysisInput {
  placeName: string
  timeZone: string
  now: Date
  current: {
    temperature: number
    apparentTemperature: number
    windSpeed: number
    humidity: number
    cloudCover: number
    precipitation: number
    weatherText: string
    visibility?: number
    aqi?: number | null
  }
  hours: LocalHourInput[]
  ensemble: LocalEnsembleHour[]
  regionSummary?: string | null
}

export interface NationalCityInput {
  name: string
  regionId: RegionId
  daily: Array<{
    date: string
    tempMin: number | null
    tempMax: number | null
    precipSum: number | null
    precipProb: number | null
  }>
  temperature: number | null
  humidity: number | null
  pressure: number | null
  cloud: number | null
  windSpeed: number | null
}

export interface NationalAnalysisInput {
  now: Date
  cities: NationalCityInput[]
  regionLines?: Array<{ regionId: RegionId; summary: string }>
}

const LOCAL_TAGS = ['5模型集成', '云图/云量', '降水雷达', '区域形势']
const NATIONAL_TAGS = ['16城形势', '云量与风', '多模式集成']

function round1(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '')
}

function hourClock(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  let hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0')
  if (hour === 24) hour = 0
  return `${hour}时`
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function whenLabel(iso: string, timeZone: string, now: Date): string {
  const key = dayKey(new Date(iso), timeZone)
  const today = dayKey(now, timeZone)
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000), timeZone)
  const clock = hourClock(iso, timeZone)
  if (key === today) return clock
  if (key === tomorrow) return `明天${clock}`
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, month: 'numeric', day: 'numeric' }).formatToParts(new Date(iso))
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  return `${Number(month)}月${Number(day)}日${clock}`
}

function upcoming<T extends { time: string }>(rows: T[], now: Date, count: number): T[] {
  const start = rows.findIndex((row) => new Date(row.time).getTime() >= now.getTime() - 30 * 60 * 1000)
  return rows.slice(start < 0 ? 0 : start, (start < 0 ? 0 : start) + count)
}

function wet(hour: LocalHourInput): boolean {
  return hour.precipitation >= 0.2 || (hour.precipProbability != null && hour.precipProbability >= 40)
}

interface RainSpan {
  start: LocalHourInput
  end: LocalHourInput
  peak: LocalHourInput
}

function rainSpans(hours: LocalHourInput[]): RainSpan[] {
  const spans: RainSpan[] = []
  let current: LocalHourInput[] = []
  const flush = () => {
    if (!current.length) return
    const peak = current.reduce((best, hour) => (hour.precipitation > best.precipitation ? hour : best), current[0])
    spans.push({ start: current[0], end: current[current.length - 1], peak })
    current = []
  }
  for (const hour of hours) {
    if (wet(hour)) current.push(hour)
    else flush()
  }
  flush()
  return spans
}

function mean(values: number[]): number | null {
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function clothing(apparent: number): string {
  if (apparent <= 0) return '穿厚外套，把头颈也护住'
  if (apparent <= 8) return '加一件外套'
  if (apparent <= 16) return '长袖即可，早晚再加一件薄外套'
  if (apparent <= 24) return '穿得轻便一些'
  return '短袖即可，注意补水'
}

function aqiLine(aqi: number | null | undefined): string | null {
  if (aqi == null || !Number.isFinite(aqi)) return null
  if (aqi <= 50) return `空气质量优（AQI ${Math.round(aqi)}）`
  if (aqi <= 100) return `空气质量良（AQI ${Math.round(aqi)}）`
  if (aqi <= 150) return `空气轻度污染（AQI ${Math.round(aqi)}），敏感的人少在户外久留`
  return `空气偏差（AQI ${Math.round(aqi)}），长时间户外建议戴口罩`
}

interface SpreadRead {
  confidence: Confidence
  note: string
  detail: string
}

function readEnsemble(hours: LocalEnsembleHour[]): SpreadRead {
  const usable = hours
    .map((hour) => {
      const temps = CHART_MODELS.map((model) => hour.byModel[model.id]).filter((value): value is number => value != null && Number.isFinite(value))
      return { hour, temps, spread: hour.spread, met: hour.met, mean: hour.mean }
    })
    .filter((row) => row.temps.length >= 2)
  if (usable.length < 4) {
    return {
      confidence: '低',
      note: '多家模式没有同时返回，这次只能作参考',
      detail: '五家模式里缺了不少小时，交叉核对还不够。',
    }
  }
  const spreads = usable.map((row) => (row.spread == null ? Math.max(...row.temps) - Math.min(...row.temps) : row.spread))
  const average = mean(spreads) ?? 0
  const wide = spreads.filter((value) => value >= 3).length
  let confidence: Confidence = '高'
  if (average >= 3.5 || wide / spreads.length >= 0.45) confidence = '低'
  else if (average >= 1.8 || wide > 0) confidence = '中'
  const sample = usable.reduce((best, row) => ((row.spread ?? 0) > (best.spread ?? 0) ? row : best), usable[0])
  let outlier = ''
  if ((sample.spread ?? 0) >= 3 && sample.mean != null) {
    const ranked = CHART_MODELS.map((model) => ({ name: model.name, value: sample.hour.byModel[model.id] })).filter(
      (item): item is { name: (typeof CHART_MODELS)[number]['name']; value: number } => item.value != null,
    )
    if (ranked.length >= 2) {
      const warm = ranked.reduce((best, item) => (item.value > best.value ? item : best))
      const cold = ranked.reduce((best, item) => (item.value < best.value ? item : best))
      outlier = `${warm.name} 偏高、${cold.name} 偏低，最大温差约 ${round1(sample.spread ?? warm.value - cold.value)}°。`
    }
  }
  const metGaps = usable
    .map((row) => (row.met != null && row.mean != null ? Math.abs(row.met - row.mean) : null))
    .filter((value): value is number => value != null)
  const metGap = mean(metGaps)
  let metLine = 'MET Norway 这次没有单独对上小时，不拿来改五家平均。'
  if (metGap != null) {
    metLine =
      metGap >= 2
        ? `MET Norway 和五家平均相差约 ${round1(metGap)}°，交叉核对后把握要收一档。`
        : `MET Norway 和五家平均相差约 ${round1(metGap)}°，两边大体同向。`
    if (metGap >= 2 && confidence === '高') confidence = '中'
  }
  const note =
    confidence === '高' ? '五家模式比较接近，把握偏高' : confidence === '中' ? '模式有分歧，把握中等' : '模式分歧偏大，把握偏低'
  return {
    confidence,
    note,
    detail: `未来 ${usable.length} 个小时，五家模式平均温差 ${round1(average)}°。${outlier}${metLine}`,
  }
}

export function analyzeLocal(input: LocalAnalysisInput): WeatherBriefing {
  const hours = upcoming(input.hours, input.now, 48)
  const ensemble = readEnsemble(upcoming(input.ensemble, input.now, 24))
  if (!hours.length) {
    return {
      scope: 'local',
      confidence: '低',
      confidenceNote: '还没有逐小时数据',
      headline: `${input.placeName}的逐小时预报还没到齐，先看实况。`,
      blocks: [
        { title: '核心结论', body: `${input.placeName}暂时缺少逐小时轨迹，结论先不往下推。` },
        { title: '今日演变与关键节点', body: '等数据回来后再看降雨和降温落在哪一个小时。' },
        { title: '多模型与云图/雷达研判', body: ensemble.detail },
        { title: '生活与出行建议', body: clothing(input.current.apparentTemperature) + '。' },
      ],
      tags: LOCAL_TAGS,
    }
  }
  const day = hours.slice(0, 24)
  const spans = rainSpans(hours)
  const nextRain = spans[0] ?? null
  const soon = nextRain && new Date(nextRain.start.time).getTime() - input.now.getTime() <= 18 * 60 * 60 * 1000 ? nextRain : null
  let peak = day[0]
  let low = day[0]
  let dropAt: { from: LocalHourInput; to: LocalHourInput; drop: number } | null = null
  for (const hour of day) {
    if (hour.temperature > peak.temperature) peak = hour
    if (hour.temperature < low.temperature) low = hour
  }
  for (let index = 1; index < day.length; index += 1) {
    const drop = day[index - 1].temperature - day[index].temperature
    if (drop >= 2.5 && (!dropAt || drop > dropAt.drop)) dropAt = { from: day[index - 1], to: day[index], drop }
  }
  const range = peak.temperature - low.temperature
  const nearPrecip = Math.max(...hours.slice(0, 6).map((hour) => hour.precipitation), input.current.precipitation)
  const rainText = soon
    ? `${whenLabel(soon.start.time, input.timeZone, input.now)}前后开始有降水，峰值在${whenLabel(soon.peak.time, input.timeZone, input.now)}（约 ${round1(soon.peak.precipitation)} mm），${whenLabel(soon.end.time, input.timeZone, input.now)}前后减弱。`
    : nextRain
      ? `更明显的降水要到${whenLabel(nextRain.start.time, input.timeZone, input.now)}以后。`
      : '未来两天没有连成片的降水时段。'
  const tempText = `最高大约 ${round1(peak.temperature)}°（${whenLabel(peak.time, input.timeZone, input.now)}），最低大约 ${round1(low.temperature)}°（${whenLabel(low.time, input.timeZone, input.now)}），日较差 ${round1(range)}°。`
  const dropText = dropAt ? `${whenLabel(dropAt.from.time, input.timeZone, input.now)}到${whenLabel(dropAt.to.time, input.timeZone, input.now)}下降约 ${round1(dropAt.drop)}°。` : ''
  const cloudNow = input.current.cloudCover
  const laterCloud = day.map((hour) => hour.cloudCover).filter((value): value is number => value != null)
  const cloudEnd = laterCloud.length ? laterCloud[laterCloud.length - 1] : null
  const cloudText =
    cloudNow >= 75
      ? `当前云量约 ${Math.round(cloudNow)}%，云层偏厚。`
      : cloudNow >= 40
        ? `当前云量约 ${Math.round(cloudNow)}%，属于有云但不封死的状态。`
        : `当前云量约 ${Math.round(cloudNow)}%，天空比较开。`
  const cloudTrend =
    cloudEnd != null && cloudEnd - cloudNow >= 20 ? '后面云量还要增厚。' : cloudEnd != null && cloudNow - cloudEnd >= 20 ? '后面云量会减下来。' : ''
  const radarText =
    nearPrecip >= 2 ? '未来几小时降水信号比较清楚。' : nearPrecip >= 0.2 ? '短时有弱降水信号。' : '短时降水信号不明显。'
  let headline = `${input.placeName}这一天以${input.current.weatherText}为主，${ensemble.note}。`
  if (soon) headline = `${input.placeName}${whenLabel(soon.start.time, input.timeZone, input.now)}起有降水，峰值在${whenLabel(soon.peak.time, input.timeZone, input.now)}，${ensemble.note}。`
  else if (dropAt && dropAt.drop >= 4) headline = `${input.placeName}气温将明显下滑，${whenLabel(dropAt.to.time, input.timeZone, input.now)}前后落到 ${round1(dropAt.to.temperature)}° 附近，${ensemble.note}。`
  else if (range >= 10) headline = `${input.placeName}昼夜温差大约 ${round1(range)}°，${ensemble.note}。`
  const advice = [clothing(input.current.apparentTemperature)]
  if (soon && new Date(soon.start.time).getTime() - input.now.getTime() <= 12 * 60 * 60 * 1000) advice.push('出门带伞')
  if (input.current.windSpeed >= 38) advice.push('风比较大，骑车和空中作业要小心')
  else if (input.current.windSpeed >= 25) advice.push('有明显的风，户外把帽子戴牢')
  const air = aqiLine(input.current.aqi)
  if (air && (input.current.aqi ?? 0) > 100) advice.push(air)
  if (input.current.visibility != null && input.current.visibility < 2000) advice.push('能见度偏低，开车把距离留够')
  const region = input.regionSummary ? `附近的区域形势：${input.regionSummary}` : '区域形势还没有同时取到，这条只看本地。'
  return {
    scope: 'local',
    confidence: ensemble.confidence,
    confidenceNote: ensemble.note,
    headline,
    blocks: [
      { title: '核心结论', body: `${headline}现在 ${round1(input.current.temperature)}°，体感 ${round1(input.current.apparentTemperature)}°。` },
      { title: '今日演变与关键节点', body: `${tempText}${dropText}${rainText}` },
      { title: '多模型与云图/雷达研判', body: `${ensemble.detail}${cloudText}${cloudTrend}${radarText}${region}` },
      { title: '生活与出行建议', body: `${advice.join('。')}。湿度 ${Math.round(input.current.humidity)}%。${air && (input.current.aqi ?? 0) <= 100 ? air + '。' : ''}` },
    ],
    tags: LOCAL_TAGS,
  }
}

interface RegionScore {
  regionId: RegionId
  name: string
  rain: number
  drop: number
  cloud: number
  wind: number
  northTemp: number | null
  pressure: number | null
  score: number
  line: string
}

function regionStats(input: NationalAnalysisInput): RegionScore[] {
  const ids = Object.keys(REGIONS) as RegionId[]
  return ids.map((regionId) => {
    const cities = input.cities.filter((city) => city.regionId === regionId)
    const name = REGIONS[regionId].name
    const rainValues = cities.flatMap((city) => city.daily.slice(0, 3).map((day) => day.precipSum)).filter((value): value is number => value != null)
    const rain = mean(rainValues) ?? 0
    const todayLows = cities.map((city) => city.daily[0]?.tempMin).filter((value): value is number => value != null)
    const laterLows = cities.map((city) => city.daily[2]?.tempMin ?? city.daily[1]?.tempMin).filter((value): value is number => value != null)
    const drop = (mean(todayLows) ?? 0) - (mean(laterLows) ?? mean(todayLows) ?? 0)
    const cloud = mean(cities.map((city) => city.cloud).filter((value): value is number => value != null)) ?? 0
    const wind = Math.max(0, ...cities.map((city) => city.windSpeed ?? 0))
    const temps = cities.map((city) => city.temperature).filter((value): value is number => value != null)
    const pressures = cities.map((city) => city.pressure).filter((value): value is number => value != null)
    const given = input.regionLines?.find((line) => line.regionId === regionId)?.summary
    const line = given?.split('。')[0] || `${name}未来三天降水大约 ${round1(rain)} mm，云量 ${cloud ? Math.round(cloud) + '%' : '还不明'}。`
    const score = rain * 2 + Math.max(0, drop) * 1.4 + (wind >= 30 ? 3 : 0) + (cloud >= 80 ? 2 : 0)
    return {
      regionId,
      name,
      rain,
      drop,
      cloud,
      wind,
      northTemp: mean(temps),
      pressure: mean(pressures),
      score,
      line,
    }
  })
}

export function analyzeNational(input: NationalAnalysisInput): WeatherBriefing {
  const regions = regionStats(input)
  const ranked = [...regions].sort((a, b) => b.score - a.score)
  const focus = ranked.filter((region) => region.score >= 4).slice(0, 3)
  const northIds = new Set<RegionId>(['north', 'northeast', 'northwest'])
  const southIds = new Set<RegionId>(['south', 'east'])
  const northTemp = mean(regions.filter((region) => northIds.has(region.regionId)).map((region) => region.northTemp).filter((value): value is number => value != null))
  const southTemp = mean(regions.filter((region) => southIds.has(region.regionId)).map((region) => region.northTemp).filter((value): value is number => value != null))
  const northPressure = mean(regions.filter((region) => northIds.has(region.regionId)).map((region) => region.pressure).filter((value): value is number => value != null))
  const southPressure = mean(regions.filter((region) => southIds.has(region.regionId)).map((region) => region.pressure).filter((value): value is number => value != null))
  const drivers: string[] = []
  if (northTemp != null && southTemp != null && southTemp - northTemp >= 8) {
    drivers.push(`南北温差大约 ${round1(southTemp - northTemp)}°，冷暖对比清楚`)
  }
  if (northPressure != null && southPressure != null && northPressure - southPressure >= 6) {
    drivers.push('北方气压更高，冷空气仍占上风')
  } else if (southPressure != null && northPressure != null && southPressure - northPressure >= 6) {
    drivers.push('南方气压偏高，高压脊的影响更靠南')
  }
  const wettest = [...regions].sort((a, b) => b.rain - a.rain)[0]
  if (wettest && wettest.rain >= 5) drivers.push(`主要雨区在${wettest.name}，三天平均降水约 ${round1(wettest.rain)} mm`)
  const cloudiest = [...regions].sort((a, b) => b.cloud - a.cloud)[0]
  if (cloudiest && cloudiest.cloud >= 70) drivers.push(`${cloudiest.name}云量明显偏厚`)
  if (!drivers.length) drivers.push('眼下没有特别强的寒潮或大范围雨带，全国以过渡天气为主')
  const laterRain = mean(
    input.cities.flatMap((city) => city.daily.slice(1, 3).map((day) => day.precipSum)).filter((value): value is number => value != null),
  )
  const earlyRain = mean(input.cities.map((city) => city.daily[0]?.precipSum).filter((value): value is number => value != null))
  let trend = '未来 24 到 72 小时，各地变化幅度不大。'
  if (laterRain != null && earlyRain != null && laterRain - earlyRain >= 3) trend = '未来 24 到 72 小时降水还会发展，雨区不必看成已经结束。'
  else if (laterRain != null && earlyRain != null && earlyRain - laterRain >= 3) trend = '未来 24 到 72 小时降水总体减弱，关注尾部的零星降雨。'
  const cooling = regions.filter((region) => region.drop >= 4).map((region) => region.name)
  if (cooling.length) trend += `${cooling.join('、')}最低气温还会再降一截。`
  const focusText = focus.length
    ? focus.map((region) => `${region.name}：${region.line}`).join('')
    : '七大区里没有同时出现强降水、剧烈降温和大风的地方，优先看本地预报。'
  const lines = regions.map((region) => `${region.name}：${region.line}`).join('')
  const headline = focus.length
    ? `全国这几天要盯${focus.map((region) => region.name).join('、')}，${drivers[0]}。`
    : `${drivers[0]}。`
  const hasCloud = input.cities.some((city) => city.cloud != null)
  const confidence: Confidence = input.cities.length >= 10 ? (hasCloud ? '高' : '中') : '低'
  return {
    scope: 'national',
    confidence,
    confidenceNote: confidence === '高' ? '16 城和云量风场都在' : confidence === '中' ? '有区域预报，云量风场不完整' : '代表城市还不够，先当形势草稿',
    headline,
    blocks: [
      { title: '全国大势总览', body: drivers.join('。') + '。' },
      { title: '重点高影响区域', body: focusText },
      { title: '未来 24–72 小时移动与演变趋势', body: trend },
      { title: '分区域关注要点', body: lines },
    ],
    tags: NATIONAL_TAGS,
  }
}

export function briefingFacts(briefing: WeatherBriefing): string {
  return [briefing.headline, ...briefing.blocks.map((block) => `${block.title}：${block.body}`), `把握：${briefing.confidence}（${briefing.confidenceNote}）`].join('\n')
}
