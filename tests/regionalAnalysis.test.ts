import { describe, expect, it } from 'vitest'
import { analyzeRegions, type CityDaily, type CitySeries } from '../src/core/regionalAnalysis'

const DATES = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']

function day(date: string, patch: Partial<CityDaily>): CityDaily {
  return {
    date,
    tempMin: 5,
    tempMax: 10,
    precipSum: 0,
    precipProb: 0,
    weatherCode: 1,
    snowfall: 0,
    ...patch,
  }
}

function city(partial: Omit<CitySeries, 'daily'> & { daily: CityDaily[] }): CitySeries {
  return partial
}

describe('regionalAnalysis', () => {
  it('writes a central cold-and-snow outlook in the requested style', () => {
    const zhengzhou = DATES.map((date, index) =>
      day(date, {
        tempMin: [8, 8, 3, 0, -2, -5, -1][index],
        weatherCode: [1, 2, 3, 71, 73, 71, 2][index],
        snowfall: [0, 0, 0, 0, 1.2, 0.4, 0][index],
      }),
    )
    const xian = DATES.map((date, index) =>
      day(date, {
        tempMin: [8, 8, 4, 2, 1, 0, 1][index],
        weatherCode: 1,
        snowfall: 0,
      }),
    )
    const outlook = analyzeRegions([
      city({ id: 'zhengzhou', name: '郑州', regionId: 'central', latitude: 34.7, longitude: 113.6, daily: zhengzhou }),
      city({ id: 'xian', name: '西安', regionId: 'central', latitude: 34.3, longitude: 108.9, daily: xian }),
    ])
    const central = outlook.regions.find((region) => region.regionId === 'central')
    expect(central?.summary).toBe('中部地区（河南、河北、陕西、湖北一带）在 12月20日–23日 将有明显降温，并伴有降雪，最低气温可能降至 -5℃ 到 0℃ 左右。')
    expect(central?.dateBadge).toBe('12月20日–23日')
    expect(central?.tags.map((tag) => tag.label)).toEqual(['明显降温', '降雪'])
    expect(outlook.summary.startsWith('中部地区（河南、河北、陕西、湖北一带）在 12月20日–23日')).toBe(true)
  })

  it('describes a wet week in south China', () => {
    const wet = DATES.map((date, index) => day(date, { precipSum: index === 3 ? 40 : 8, precipProb: 70, weatherCode: 63, tempMin: 16, tempMax: 22 }))
    const outlook = analyzeRegions([
      city({ id: 'guangzhou', name: '广州', regionId: 'south', latitude: 23.1, longitude: 113.3, daily: wet }),
      city({ id: 'nanning', name: '南宁', regionId: 'south', latitude: 22.8, longitude: 108.3, daily: wet }),
    ])
    const south = outlook.regions.find((region) => region.regionId === 'south')
    expect(south?.summary).toContain('华南地区未来一周维持多雨格局，局部有中到大雨。')
  })

  it('does not call a 5.9°C drop a cold wave', () => {
    const mild = DATES.map((date, index) => day(date, { tempMin: [10, 10, 10, 10, 4.1, 9, 9][index] }))
    const outlook = analyzeRegions([city({ id: 'shanghai', name: '上海', regionId: 'east', latitude: 31.2, longitude: 121.5, daily: mild })])
    const east = outlook.regions.find((region) => region.regionId === 'east')
    expect(east?.summary.includes('降温')).toBe(false)
  })

  it('fires a cold wave at exactly 6°C', () => {
    const drop = DATES.map((date, index) => day(date, { tempMin: [10, 4, 4, 4, 4, 4, 4][index], weatherCode: 1, snowfall: 0 }))
    const outlook = analyzeRegions([city({ id: 'beijing', name: '北京', regionId: 'north', latitude: 39.9, longitude: 116.4, daily: drop })])
    expect(outlook.regions.find((region) => region.regionId === 'north')?.summary).toContain('将有一次降温过程')
  })

  it('stays quiet when every anchor is empty', () => {
    const empty = DATES.map((date) => day(date, { tempMin: null, tempMax: null, precipSum: null, precipProb: null, weatherCode: null, snowfall: null }))
    const outlook = analyzeRegions([city({ id: 'a', name: '甲', regionId: 'north', latitude: 1, longitude: 1, daily: empty })])
    expect(outlook.summary).toBe('暂时没有足够的区域预报数据。')
  })
})
