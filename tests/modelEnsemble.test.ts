import { describe, expect, it } from 'vitest'
import {
  FIVE_MODEL_IDS,
  MET_SERIES,
  buildCompareRows,
  fiveModelStats,
  formatSpread,
  hourlyTemperatureSpread,
  metricValues,
  spreadIsWide,
  type MetricSample,
} from '../src/core/modelEnsemble'
import { parseModelComparison } from '../src/providers/openMeteo'

const FIVE = ['ecmwf_ifs025', 'jma_seamless', 'ncep_gfs_seamless', 'dwd_icon_seamless', 'cma_grapes_global'] as const

function sample(temperature: number[]): Record<string, MetricSample> {
  const models: Record<string, MetricSample> = {}
  FIVE.forEach((id, index) => {
    models[id] = {
      temperature: temperature[index] ?? null,
      precipitation: index === 2 ? 1.5 : 0,
      precipProbability: index === 4 ? null : (index + 1) * 10,
    }
  })
  models.met = { temperature: 100, precipitation: 50, precipProbability: 100 }
  return models
}

describe('five-model ensemble', () => {
  it('averages only the five Open-Meteo models and keeps MET out of the mean and spread', () => {
    expect(FIVE_MODEL_IDS).not.toContain(MET_SERIES.id)
    expect(FIVE_MODEL_IDS).not.toContain('met')
    const models = sample([1, 2, 3, 4, 5])
    const temperature = fiveModelStats(metricValues(models, 'temperature'))
    expect(temperature.mean).toBe(3)
    expect(temperature.min).toBe(1)
    expect(temperature.max).toBe(5)
    expect(temperature.spread).toBe(4)
    expect(hourlyTemperatureSpread(models)).toBe(4)
    const probability = fiveModelStats(metricValues(models, 'precipProbability'))
    expect(probability.mean).toBe(25)
    expect(probability.spread).toBe(30)
    const rain = fiveModelStats(metricValues(models, 'precipitation'))
    expect(rain.mean).toBe(0.3)
    expect(rain.max).toBe(1.5)
    expect(formatSpread(3.8)).toBe('差 3.8°')
    expect(formatSpread(3, 'imperial')).toBe('差 5.4°')
    expect(spreadIsWide(3)).toBe(true)
    expect(spreadIsWide(2.9)).toBe(false)
    expect(hourlyTemperatureSpread({ ecmwf_ifs025: { temperature: 1, precipitation: null, precipProbability: null } })).toBeNull()
  })

  it('aligns MET beside the five-model rows without changing the average', () => {
    const early = '2026-12-17T00:00:00.000Z'
    const late = '2026-12-18T00:00:00.000Z'
    const hours = [
      { time: early, models: sample([10, 12, 14, 11, 13]) },
      { time: late, models: sample([1, 2, 3, 4, 5]) },
    ]
    const rows = buildCompareRows(
      hours,
      'temperature',
      [{ time: '2026-12-18T00:00:00Z', temperature: 99, precipitation: 8, precipProbability: null }],
      Date.parse('2026-12-18T00:10:00.000Z'),
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].time).toBe(late)
    expect(rows[0].mean).toBe(3)
    expect(rows[0].spread).toBe(4)
    expect(rows[0].met).toBe(99)
    const rain = buildCompareRows(hours, 'precipitation', [{ time: late, temperature: 99, precipitation: 8, precipProbability: null }], Date.parse(late))
    expect(rain[0].mean).toBe(0.3)
    expect(rain[0].met).toBe(8)
    expect(rain[0].max).toBe(1.5)
  })

  it('parses hourly precipitation and keeps null probabilities', () => {
    const parsed = parseModelComparison(
      {
        timezone: 'Asia/Shanghai',
        utc_offset_seconds: 28800,
        hourly: {
          time: ['2026-12-18T08:00'],
          temperature_2m_ecmwf_ifs025: [1],
          temperature_2m_jma_seamless: [2],
          temperature_2m_ncep_gfs_seamless: [3],
          temperature_2m_dwd_icon_seamless: [4],
          temperature_2m_cma_grapes_global: [5],
          precipitation_ecmwf_ifs025: [0],
          precipitation_ncep_gfs_seamless: [1.5],
          precipitation_probability_ecmwf_ifs025: [10],
          precipitation_probability_jma_seamless: [null],
          precipitation_probability_cma_grapes_global: [null],
        },
      },
      [...FIVE],
    )
    expect(parsed.hours).toHaveLength(1)
    expect(parsed.hours[0].models.ecmwf_ifs025.temperature).toBe(1)
    expect(parsed.hours[0].models.ncep_gfs_seamless.precipitation).toBe(1.5)
    expect(parsed.hours[0].models.jma_seamless.precipProbability).toBeNull()
    expect(parsed.hours[0].models.cma_grapes_global.precipProbability).toBeNull()
    const stats = fiveModelStats(metricValues(parsed.hours[0].models, 'temperature'))
    expect(stats.mean).toBe(3)
    expect(stats.spread).toBe(4)
  })
})
