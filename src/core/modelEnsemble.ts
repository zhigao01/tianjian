import type { Units } from '@/types/weather'

export type EnsembleMetric = 'temperature' | 'precipitation' | 'precipProbability'

export interface MetricSample {
  temperature: number | null
  precipitation: number | null
  precipProbability: number | null
}

/**
 * The five Open-Meteo models that form the mean and the min–max band.
 * MET Norway is a separate toggle and must never be added here.
 */
export const CHART_MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF', color: '#2563eb' },
  { id: 'jma_seamless', name: 'JMA', color: '#db2777' },
  { id: 'ncep_gfs_seamless', name: 'GFS', color: '#059669' },
  { id: 'dwd_icon_seamless', name: 'ICON', color: '#d97706' },
  { id: 'cma_grapes_global', name: 'CMA', color: '#7c3aed' },
] as const

export const FIVE_MODEL_IDS: readonly string[] = CHART_MODELS.map((model) => model.id)

export const MET_SERIES = { id: 'met', name: 'MET', color: '#0f766e' } as const

/** Temperature disagreement that deserves a warmer accent, in Celsius. */
export const SPREAD_WIDE_C = 3

export interface EnsembleStats {
  mean: number | null
  min: number | null
  max: number | null
  spread: number | null
}

export function fiveModelStats(values: Array<number | null | undefined>): EnsembleStats {
  const present = values.filter((value): value is number => value != null && Number.isFinite(value))
  if (!present.length) return { mean: null, min: null, max: null, spread: null }
  const min = Math.min(...present)
  const max = Math.max(...present)
  const mean = present.reduce((sum, value) => sum + value, 0) / present.length
  return {
    mean,
    min,
    max,
    spread: present.length >= 2 ? max - min : null,
  }
}

/** Reads only the five Open-Meteo ids. Any other key, including MET, is ignored. */
export function metricValues(models: Record<string, MetricSample | undefined>, metric: EnsembleMetric): Array<number | null> {
  return FIVE_MODEL_IDS.map((id) => {
    const value = models[id]?.[metric]
    return value == null || !Number.isFinite(value) ? null : value
  })
}

export function hourlyTemperatureSpread(models: Record<string, MetricSample | undefined>): number | null {
  return fiveModelStats(metricValues(models, 'temperature')).spread
}

export function spreadIsWide(spreadCelsius: number): boolean {
  return spreadCelsius >= SPREAD_WIDE_C
}

export function formatSpread(spreadCelsius: number, units: Units = 'metric'): string {
  const shown = units === 'imperial' ? (spreadCelsius * 9) / 5 : spreadCelsius
  return `差 ${shown.toFixed(1)}°`
}

export function hourBucket(iso: string): string {
  const time = new Date(iso).getTime()
  if (!Number.isFinite(time)) return iso
  return new Date(Math.floor(time / 3_600_000) * 3_600_000).toISOString()
}

export interface CompareRow {
  time: string
  byModel: Record<string, number | null>
  met: number | null
  mean: number | null
  min: number | null
  max: number | null
  spread: number | null
}

export interface MetHourLike {
  time: string
  temperature: number
  precipitation: number
  precipProbability: number | null
}

function finiteMetric(value: number | null | undefined): number | null {
  return value == null || !Number.isFinite(value) ? null : value
}

/**
 * 48-hour rows for the comparison chart.
 * `met` is aligned by hour for its own line and is not part of mean, min, max, or spread.
 */
export function buildCompareRows(
  hours: Array<{ time: string; models: Record<string, MetricSample | undefined> }>,
  metric: EnsembleMetric,
  metHours: MetHourLike[] | null,
  now = Date.now(),
  count = 48,
): CompareRow[] {
  const start = hours.findIndex((hour) => new Date(hour.time).getTime() >= now - 30 * 60 * 1000)
  const index = start < 0 ? 0 : start
  const window = hours.slice(index, index + count)
  const met = new Map<string, MetricSample>()
  for (const hour of metHours ?? []) {
    met.set(hourBucket(hour.time), {
      temperature: finiteMetric(hour.temperature),
      precipitation: finiteMetric(hour.precipitation),
      precipProbability: finiteMetric(hour.precipProbability),
    })
  }
  return window.map((hour) => {
    const byModel: Record<string, number | null> = {}
    for (const id of FIVE_MODEL_IDS) byModel[id] = finiteMetric(hour.models[id]?.[metric])
    const stats = fiveModelStats(FIVE_MODEL_IDS.map((id) => byModel[id]))
    const metSample = met.get(hourBucket(hour.time))
    return {
      time: hour.time,
      byModel,
      met: metSample ? finiteMetric(metSample[metric]) : null,
      mean: stats.mean,
      min: stats.min,
      max: stats.max,
      spread: stats.spread,
    }
  })
}
