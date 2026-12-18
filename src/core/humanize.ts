export type AgreementLevel = '高一致' | '基本一致' | '分歧较大'

export type AgreementTopic = '降温' | '升温' | '有雨' | '晴好'

const WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

export function agreementLevel(spreadC: number): AgreementLevel {
  if (!Number.isFinite(spreadC)) return '分歧较大'
  if (spreadC <= 2) return '高一致'
  if (spreadC <= 4) return '基本一致'
  return '分歧较大'
}

export function precipPhrase(probability: number | null | undefined, when: string): string {
  if (probability == null || Number.isNaN(probability)) {
    return `${when}降水趋势还不明确`
  }
  const p = Math.round(probability)
  if (p < 10) return `${when}基本没什么雨`
  if (p < 30) return `${when}下雨的可能性不大（约 ${p}%）`
  if (p < 55) return `${when}有可能下雨（约 ${p}%），可以备一把伞`
  if (p < 80) return `${when}有较大可能下雨（约 ${p}%），出门建议带伞`
  return `${when}很可能下雨（约 ${p}%），出门记得带伞`
}

export function temperatureShiftPhrase(fromC: number, toC: number, when: string): string {
  const delta = toC - fromC
  const mag = Math.abs(Math.round(delta))
  if (delta <= -6) return `${when}降温比较明显，大约低 ${mag}℃`
  if (delta <= -3) return `${when}会凉一些，大约低 ${mag}℃`
  if (delta >= 6) return `${when}升温比较明显，大约高 ${mag}℃`
  if (delta >= 3) return `${when}会暖和一些，大约高 ${mag}℃`
  return `${when}气温变化不大`
}

export function stretchOutlook(dryDays: number): string | null {
  if (dryDays >= 3) return '未来三天晴天把握较大'
  return null
}

export function weekendCoolingPhrase(): string {
  return '周末降温概率较高'
}

export function modelAgreementPhrase(
  agree: number,
  total: number,
  topic: AgreementTopic,
  opts?: { includesDomestic?: boolean; includesForeign?: boolean },
): string {
  const who = opts?.includesDomestic && opts?.includesForeign ? '国外/国内模型' : '模型'
  return `${agree}/${total} 个${who}一致看${topic}`
}

interface Civil {
  year: number
  month: number
  day: number
  hour: number
  weekday: number
}

function zonedParts(instant: Date, timeZone: string): Civil {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  })
  const bag: Record<string, string> = {}
  for (const part of fmt.formatToParts(instant)) bag[part.type] = part.value
  let hour = Number(bag.hour)
  if (hour === 24) hour = 0
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    weekday: WEEKDAY[bag.weekday] ?? 0,
  }
}

function dateKey(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function dayDiff(fromKey: string, toKey: string): number {
  const a = Date.parse(`${fromKey}T00:00:00Z`)
  const b = Date.parse(`${toKey}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

function dayPart(hour: number): '上午' | '下午' | '晚上' {
  if (hour < 11) return '上午'
  if (hour < 17) return '下午'
  return '晚上'
}

export function describeWindow(iso: string, now: Date, timeZone = 'Asia/Shanghai'): string {
  const target = zonedParts(new Date(iso), timeZone)
  const todayKey = dateKey(now, timeZone)
  const targetKey = dateKey(new Date(iso), timeZone)
  const diff = dayDiff(todayKey, targetKey)
  const weekend = target.weekday === 0 || target.weekday === 6
  const part = dayPart(target.hour)
  if (diff === 0) return `今天${part}`
  if (diff === 1) return `明天${part}`
  if (weekend && diff > 1 && diff <= 6) return '周末'
  if (diff === 2) return '后天'
  return `${target.month}月${target.day}日`
}

export function describeDay(dateIso: string, now: Date, timeZone = 'Asia/Shanghai'): string {
  const todayKey = dateKey(now, timeZone)
  const diff = dayDiff(todayKey, dateIso)
  const weekday = new Date(`${dateIso}T12:00:00Z`).getUTCDay()
  const weekend = weekday === 0 || weekday === 6
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (weekend && diff > 1 && diff <= 6) return '周末'
  if (diff === 2) return '后天'
  const [, month, day] = dateIso.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function isWeekendDate(dateIso: string): boolean {
  const weekday = new Date(`${dateIso}T12:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}

const SKY: Record<number, string> = {
  0: '晴到少云',
  1: '以晴为主',
  2: '多云',
  3: '云量较多',
}

export function skyPhrase(code: number, when: string): string {
  if (code === 45 || code === 48) return `${when}有雾，能见度一般`
  if (code >= 95) return `${when}可能有雷雨`
  if ([71, 73, 75, 77, 85, 86].includes(code)) return `${when}有降雪`
  if ([61, 63, 65, 80, 81, 82, 51, 53, 55].includes(code)) return `${when}有降水`
  return `${when}${SKY[code] ?? '天气变化不大'}`
}

export interface HourSnap {
  time: string
  temperature: number
  precipProbability: number | null
}

export function currentTakeaway(input: {
  hourly: HourSnap[]
  now?: Date
  timeZone?: string
  dryDays?: number
  coolingAgree?: number
  coolingTotal?: number
  coolingDomestic?: boolean
  coolingForeign?: boolean
  weekendCooling?: boolean
}): string {
  const now = input.now ?? new Date()
  const tz = input.timeZone ?? 'Asia/Shanghai'
  const upcoming = input.hourly
    .filter((hour) => new Date(hour.time).getTime() >= now.getTime() - 30 * 60 * 1000)
    .slice(0, 24)
  if (!upcoming.length) return '正在整理最新的天气说法'

  let wettest = upcoming[0]
  for (const hour of upcoming) {
    if ((hour.precipProbability ?? -1) > (wettest.precipProbability ?? -1)) wettest = hour
  }
  if ((wettest.precipProbability ?? 0) >= 55) {
    return precipPhrase(wettest.precipProbability, describeWindow(wettest.time, now, tz))
  }
  if (input.weekendCooling) return weekendCoolingPhrase()
  if (
    input.coolingAgree != null &&
    input.coolingTotal != null &&
    input.coolingTotal > 0 &&
    input.coolingAgree >= 4 &&
    input.coolingAgree / input.coolingTotal >= 0.6
  ) {
    return modelAgreementPhrase(input.coolingAgree, input.coolingTotal, '降温', {
      includesDomestic: input.coolingDomestic,
      includesForeign: input.coolingForeign,
    })
  }
  const sunny = stretchOutlook(input.dryDays ?? 0)
  if (sunny) return sunny
  if ((wettest.precipProbability ?? 0) >= 30) {
    return precipPhrase(wettest.precipProbability, describeWindow(wettest.time, now, tz))
  }
  const later = upcoming.find((hour) => new Date(hour.time).getTime() >= now.getTime() + 10 * 3600_000) ?? upcoming.at(-1)
  if (later) return temperatureShiftPhrase(upcoming[0].temperature, later.temperature, '接下来')
  return '接下来一天天气比较平稳'
}

export function hourlyHighlight(hourly: HourSnap[], now = new Date(), timeZone = 'Asia/Shanghai'): string {
  const upcoming = hourly
    .filter((hour) => new Date(hour.time).getTime() >= now.getTime() - 30 * 60 * 1000)
    .slice(0, 24)
  if (!upcoming.length) return '小时预报还在路上'
  let wettest = upcoming[0]
  for (const hour of upcoming) {
    if ((hour.precipProbability ?? -1) > (wettest.precipProbability ?? -1)) wettest = hour
  }
  if ((wettest.precipProbability ?? 0) >= 30) {
    return precipPhrase(wettest.precipProbability, describeWindow(wettest.time, now, timeZone))
  }
  const later = upcoming.find((hour) => new Date(hour.time).getTime() >= now.getTime() + 10 * 3600_000) ?? upcoming.at(-1)
  if (!later) return '接下来几个小时变化不大'
  const shift = temperatureShiftPhrase(upcoming[0].temperature, later.temperature, '接下来')
  if (shift.includes('变化不大') && (wettest.precipProbability ?? 0) < 10) return '接下来一天大致平稳，下雨的可能很小'
  return shift
}

export function dailyTakeaway(input: {
  date: string
  now?: Date
  timeZone?: string
  precipProbability: number | null
  tempMin: number
  tempMax: number
  previousMin?: number | null
  weatherCode: number
  agreement?: AgreementLevel
  weekendCooling?: boolean
}): string {
  const now = input.now ?? new Date()
  const when = describeDay(input.date, now, input.timeZone ?? 'Asia/Shanghai')
  if ((input.precipProbability ?? 0) >= 55) return precipPhrase(input.precipProbability, when)
  if (input.weekendCooling && (when === '周末' || isWeekendDate(input.date))) return weekendCoolingPhrase()
  if ((input.precipProbability ?? 0) >= 30) return precipPhrase(input.precipProbability, when)
  if (input.previousMin != null && Number.isFinite(input.previousMin)) {
    const shift = temperatureShiftPhrase(input.previousMin, input.tempMin, when)
    if (!shift.endsWith('气温变化不大')) return shift
  }
  if (input.weatherCode <= 2 && (input.precipProbability ?? 0) < 20) {
    return when === '今天' ? '今天晴天把握较大' : `${when}晴天把握较大`
  }
  if (input.agreement === '分歧较大') return `${when}各模式分歧较大，气温还有变数`
  const span = Math.round(input.tempMax - input.tempMin)
  if (span >= 12) return `${when}昼夜温差大，大约 ${span}℃`
  return skyPhrase(input.weatherCode, when)
}
