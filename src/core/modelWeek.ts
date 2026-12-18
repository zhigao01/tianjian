import { agreementLevel, modelAgreementPhrase, type AgreementLevel } from './humanize'

export interface ModelDayValue {
  tempMin: number | null
  tempMax: number | null
  precipSum: number | null
  precipProb: number | null
  weatherCode: number | null
}

export interface RawModelDay {
  date: string
  models: Record<string, ModelDayValue>
}

export interface ModelWeekDay {
  date: string
  byModel: Record<string, ModelDayValue>
  consensus: {
    tempMin: number | null
    tempMax: number | null
    precipProb: number | null
    precipSum: number | null
    weatherCode: number | null
    spread: number | null
    agreement: AgreementLevel
  }
}

export interface CoolingCount {
  agree: number
  total: number
  includesDomestic: boolean
  includesForeign: boolean
}

const DOMESTIC = new Set(['cma_grapes_global'])

function mean(values: number[]): number | null {
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function nums(values: Array<number | null | undefined>): number[] {
  return values.filter((value): value is number => value != null && Number.isFinite(value))
}

const SNOW = new Set([71, 73, 75, 77, 85, 86])
const THUNDER = new Set([95, 96, 99])
const RAIN = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82])

function bucket(code: number): number {
  if (SNOW.has(code)) return 5
  if (THUNDER.has(code)) return 4
  if (RAIN.has(code)) return 3
  if (code === 45 || code === 48) return 2
  if (code >= 3) return 1
  return 0
}

export function consensusCode(codes: Array<number | null>): number | null {
  const present = codes.filter((code): code is number => code != null)
  if (!present.length) return null
  const tally = new Map<number, { count: number; codes: number[] }>()
  for (const code of present) {
    const key = bucket(code)
    const row = tally.get(key) ?? { count: 0, codes: [] }
    row.count += 1
    row.codes.push(code)
    tally.set(key, row)
  }
  let bestKey = 0
  let bestCount = -1
  for (const [key, row] of tally) {
    if (row.count > bestCount || (row.count === bestCount && key > bestKey)) {
      bestKey = key
      bestCount = row.count
    }
  }
  const chosen = tally.get(bestKey)?.codes ?? present
  const sorted = [...chosen].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? null
}

export function buildModelWeek(days: RawModelDay[]): ModelWeekDay[] {
  return days.map((day) => {
    const entries = Object.values(day.models)
    const maxes = nums(entries.map((entry) => entry.tempMax))
    const mins = nums(entries.map((entry) => entry.tempMin))
    const spread = maxes.length >= 2 ? Math.max(...maxes) - Math.min(...maxes) : mins.length >= 2 ? Math.max(...mins) - Math.min(...mins) : null
    return {
      date: day.date,
      byModel: day.models,
      consensus: {
        tempMin: mean(mins),
        tempMax: mean(maxes),
        precipProb: mean(nums(entries.map((entry) => entry.precipProb))),
        precipSum: mean(nums(entries.map((entry) => entry.precipSum))),
        weatherCode: consensusCode(entries.map((entry) => entry.weatherCode)),
        spread,
        agreement: agreementLevel(spread ?? Number.NaN),
      },
    }
  })
}

export function countCoolingModels(week: ModelWeekDay[]): CoolingCount {
  if (week.length < 2) return { agree: 0, total: 0, includesDomestic: false, includesForeign: false }
  const ids = Object.keys(week[0].byModel)
  let agree = 0
  let total = 0
  let includesDomestic = false
  let includesForeign = false
  for (const id of ids) {
    const today = week[0].byModel[id]?.tempMin
    const tomorrow = week[1].byModel[id]?.tempMin
    if (today == null || tomorrow == null) continue
    total += 1
    if (tomorrow <= today - 3) {
      agree += 1
      if (DOMESTIC.has(id)) includesDomestic = true
      else includesForeign = true
    }
  }
  return { agree, total, includesDomestic, includesForeign }
}

export function coolingSentence(count: CoolingCount): string | null {
  if (count.total < 3 || count.agree < 3) return null
  return modelAgreementPhrase(count.agree, count.total, '降温', {
    includesDomestic: count.includesDomestic,
    includesForeign: count.includesForeign,
  })
}

export function weekendCoolingLikely(week: ModelWeekDay[], now = new Date(), timeZone = 'Asia/Shanghai'): boolean {
  if (!week.length) return false
  const todayMin = week[0].consensus.tempMin
  if (todayMin == null) return false
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const todayKey = formatter.format(now)
  for (const day of week) {
    if (day.date <= todayKey) continue
    const weekday = new Date(`${day.date}T12:00:00Z`).getUTCDay()
    if (weekday !== 0 && weekday !== 6) continue
    if (day.consensus.tempMin == null) continue
    const drop = todayMin - day.consensus.tempMin
    if (drop >= 3 && day.consensus.agreement !== '高一致') return true
  }
  return false
}

export function dryDayCount(days: Array<{ precipSum: number; precipProbability: number | null; weatherCode: number }>): number {
  let run = 0
  let best = 0
  for (const day of days.slice(0, 3)) {
    const dry = day.weatherCode <= 2 && day.precipSum < 0.5 && (day.precipProbability ?? 0) < 30
    if (dry) {
      run += 1
      best = Math.max(best, run)
    } else {
      break
    }
  }
  return best
}
