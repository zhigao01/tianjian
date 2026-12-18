import { describe, expect, it } from 'vitest'
import { buildModelWeek, countCoolingModels } from '../src/core/modelWeek'
import { ANCHORS } from '../src/core/regionalAnalysis'
import { describeMetSymbol, wmoIcon, wmoText } from '../src/providers/weatherCodes'
import { localTimeToIso, modelComparisonUrl, openMeteoForecastUrl, parseModelComparison, parseOpenMeteoForecast, parseRegionalBatch, regionalBatchUrl } from '../src/providers/openMeteo'
import { parseMetNorway } from '../src/providers/metNorway'

describe('weather codes', () => {
  it('maps WMO codes to Chinese and day or night icons', () => {
    expect(wmoText(0)).toBe('晴')
    expect(wmoText(63)).toBe('中雨')
    expect(wmoText(95)).toBe('雷暴')
    expect(wmoIcon(0, true)).toBe('clear-day')
    expect(wmoIcon(0, false)).toBe('clear-night')
    expect(wmoIcon(73, true)).toBe('snow')
  })

  it('reads MET Norway symbol codes', () => {
    expect(describeMetSymbol('clearsky_night')).toMatchObject({ icon: 'clear-night', text: '晴', isDay: false })
    expect(describeMetSymbol('heavyrain').text).toBe('大雨')
    expect(describeMetSymbol('partlycloudy_day').icon).toBe('partly-day')
  })
})

describe('open-meteo adapters', () => {
  it('converts local timestamps with the reported offset', () => {
    expect(localTimeToIso('2026-12-18T02:15', 8 * 3600)).toBe('2026-12-17T18:15:00.000Z')
  })

  it('parses a single-model forecast', () => {
    const bundle = parseOpenMeteoForecast(
      {
        latitude: 39.9,
        longitude: 116.4,
        timezone: 'Asia/Shanghai',
        utc_offset_seconds: 28800,
        current: { time: '2026-12-18T02:15', temperature_2m: -4.8, weather_code: 0, is_day: 0, wind_speed_10m: 12 },
        hourly: {
          time: ['2026-12-18T02:00'],
          temperature_2m: [-4.8],
          precipitation_probability: [10],
          precipitation: [0],
          weather_code: [0],
          wind_speed_10m: [12],
          relative_humidity_2m: [40],
          apparent_temperature: [-9],
          is_day: [0],
        },
        daily: {
          time: ['2026-12-18'],
          weather_code: [1],
          temperature_2m_max: [1],
          temperature_2m_min: [-7],
          precipitation_sum: [0],
          precipitation_probability_max: [10],
          wind_speed_10m_max: [20],
        },
      },
      'best_match',
    )
    expect(bundle.current.temperature).toBe(-4.8)
    expect(bundle.current.icon).toBe('clear-night')
    expect(bundle.hourly[0].precipProbability).toBe(10)
    expect(bundle.daily[0].tempMin).toBe(-7)
    expect(bundle.current.observedAt).toBe('2026-12-17T18:15:00.000Z')
  })

  it('reads suffixed multi-model series and keeps null probabilities', () => {
    const parsed = parseModelComparison(
      {
        timezone: 'Asia/Shanghai',
        utc_offset_seconds: 28800,
        hourly: {
          time: ['2026-12-18T02:00'],
          temperature_2m_ecmwf_ifs025: [-6.1],
          temperature_2m_cma_grapes_global: [-4.2],
        },
        daily: {
          time: ['2026-12-18', '2026-12-19'],
          temperature_2m_min_ecmwf_ifs025: [-7, -10],
          temperature_2m_max_ecmwf_ifs025: [0, 1],
          temperature_2m_min_cma_grapes_global: [-3, -8],
          temperature_2m_max_cma_grapes_global: [2, 1],
          precipitation_probability_max_ecmwf_ifs025: [0, 10],
          precipitation_probability_max_cma_grapes_global: [null, null],
          precipitation_sum_ecmwf_ifs025: [0, 0],
          precipitation_sum_cma_grapes_global: [0, 1],
          weather_code_ecmwf_ifs025: [3, 2],
          weather_code_cma_grapes_global: [3, 71],
        },
      },
      ['ecmwf_ifs025', 'cma_grapes_global'],
    )
    expect(parsed.nowTemp.ecmwf_ifs025).toBe(-6.1)
    expect(parsed.days[0].models.cma_grapes_global.precipProb).toBeNull()
    const week = buildModelWeek(parsed.days)
    expect(week[0].consensus.agreement).toBe('高一致')
    const cooling = countCoolingModels(week)
    expect(cooling.agree).toBe(2)
    expect(cooling.includesDomestic).toBe(true)
    expect(cooling.includesForeign).toBe(true)
  })

  it('asks for the five comparison models and sixteen regional anchors in one request', () => {
    const comparison = modelComparisonUrl(39.9, 116.4)
    expect(new URL(comparison).searchParams.get('hourly')).toBe('temperature_2m,precipitation,precipitation_probability')
    for (const id of ['ecmwf_ifs025', 'ncep_gfs_seamless', 'jma_seamless', 'cma_grapes_global', 'dwd_icon_seamless']) {
      expect(comparison).toContain(id)
    }
    expect(openMeteoForecastUrl(39.9, 116.4, 'best_match')).not.toContain('models=')
    expect(openMeteoForecastUrl(39.9, 116.4, 'ecmwf_ifs')).toContain('models=ecmwf_ifs')
    const regional = decodeURIComponent(regionalBatchUrl())
    expect(regional.split('latitude=')[1]?.split('&')[0]?.split(',')).toHaveLength(ANCHORS.length)
    expect(ANCHORS).toHaveLength(16)
    const series = parseRegionalBatch(
      [
        {
          daily: {
            time: ['2026-12-18'],
            temperature_2m_min_ecmwf_ifs025: [-1],
            temperature_2m_min_jma_seamless: [-3],
            weather_code_ecmwf_ifs025: [1],
            weather_code_jma_seamless: [1],
          },
        },
      ],
      [ANCHORS[0]],
    )
    expect(series[0].daily[0].tempMin).toBe(-2)
    expect(series).toHaveLength(1)
  })
})

describe('met norway adapter', () => {
  it('converts wind from m/s and keeps the night symbol', () => {
    const bundle = parseMetNorway(
      {
        properties: {
          timeseries: [
            {
              time: '2026-12-17T18:00:00Z',
              data: {
                instant: { details: { air_temperature: -4.9, wind_speed: 4, relative_humidity: 44, air_pressure_at_sea_level: 1035, cloud_area_fraction: 0, wind_from_direction: 10 } },
                next_1_hours: { summary: { symbol_code: 'clearsky_night' }, details: { precipitation_amount: 0 } },
              },
            },
          ],
        },
      },
      39.9,
      116.4,
    )
    expect(bundle.current.windSpeed).toBeCloseTo(14.4)
    expect(bundle.current.icon).toBe('clear-night')
    expect(bundle.current.weatherText).toBe('晴')
    expect(bundle.attribution[0]).toContain('MET Norway')
  })
})
