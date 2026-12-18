import { describe, expect, it } from 'vitest'
import { GEO_ATTEMPTS, tryPositionAttempts } from '../src/geo/geolocate'
import { SEARCH_DEBOUNCE_MS, mergePlaceResults } from '../src/geo/geocode'
import {
  composePlace,
  levelsFromBigDataCloud,
  levelsFromNominatim,
  mergeSelectedPlace,
  placeFromOpenMeteo,
} from '../src/geo/placeFormat'
import { bigDataCloudReverseUrl, nominatimReverseUrl, resolveAdministrativePlace } from '../src/geo/reverseGeocode'
import { openMeteoForecastUrl } from '../src/providers/openMeteo'

describe('reverse geocode formatting', () => {
  it('titles a village and keeps the county and township in the subtitle', () => {
    const place = composePlace(
      levelsFromNominatim(
        {
          hamlet: '卢村',
          town: '宏村镇',
          county: '黟县',
          city: '黄山市',
          state: '安徽省',
          country: '中国',
        },
        '拾伍·僻巷, 黄湖线, 卢村, 宏村镇, 黟县, 黄山市, 安徽省, 中国',
      ),
      30.004784,
      117.984731,
    )
    expect(place).toMatchObject({
      name: '卢村',
      admin: '安徽省 · 黄山市 · 黟县 · 宏村镇',
      precision: 'village',
      country: '中国',
    })
  })

  it('keeps a searched village name and fills the missing county from the reverse result', () => {
    const picked = placeFromOpenMeteo({
      name: '宏村',
      country: '中国',
      admin1: '安徽',
      admin2: '黄山市',
      feature_code: 'PPL',
      latitude: 30.00361,
      longitude: 117.98167,
    })
    expect(picked).toMatchObject({ name: '宏村', precision: 'village', admin: '安徽 · 黄山市' })
    const resolved = composePlace(
      levelsFromNominatim({ village: '宏村', town: '宏村镇', county: '黟县', city: '黄山市', state: '安徽省', country: '中国' }),
      picked.latitude,
      picked.longitude,
    )
    expect(mergeSelectedPlace(picked, resolved)).toMatchObject({
      name: '宏村',
      admin: '安徽省 · 黄山市 · 黟县 · 宏村镇',
      precision: 'village',
    })
  })

  it('formats a town, including a prefecture that Nominatim only put in the display name', () => {
    const place = composePlace(
      levelsFromNominatim({ town: '西塘镇', city: '嘉善县', state: '浙江省', country: '中国' }, '西塘镇, 嘉善县, 嘉兴市, 浙江省, 中国'),
      30.941703,
      120.887081,
    )
    expect(place).toMatchObject({
      name: '西塘镇',
      admin: '浙江省 · 嘉兴市 · 嘉善县 · 西塘镇',
      precision: 'township',
    })
  })

  it('formats a county with its province and prefecture', () => {
    const place = composePlace(
      levelsFromNominatim({ county: '兰考县', region: '开封市', state: '河南省', country: '中国' }, '兰考县, 开封市, 河南省, 中国'),
      34.8775,
      114.965833,
    )
    expect(place).toMatchObject({
      name: '兰考县',
      admin: '河南省 · 开封市 · 兰考县',
      precision: 'county',
    })
  })

  it('reads a BigDataCloud township when that is the finest level', () => {
    const place = composePlace(
      levelsFromBigDataCloud({
        locality: '黟县',
        localityInfo: {
          administrative: [
            { name: '中华人民共和国', adminLevel: 2 },
            { name: '安徽省', adminLevel: 4 },
            { name: '黄山市', adminLevel: 5 },
            { name: '黟县', adminLevel: 6 },
            { name: '宏村镇', adminLevel: 8 },
          ],
        },
      }),
      30.00361,
      117.98167,
    )
    expect(place).toMatchObject({
      name: '宏村镇',
      admin: '安徽省 · 黄山市 · 黟县 · 宏村镇',
      country: '中国',
      precision: 'township',
    })
    expect(place.admin).not.toContain('中华人民共和国')
  })

  it('falls back to coordinates when every source is empty', async () => {
    const place = await resolveAdministrativePlace(39.9, 116.4, {
      adapters: {
        nominatim: async () => null,
        bigDataCloud: async () => null,
      },
    })
    expect(place.precision).toBe('coordinate')
    expect(place.name).toContain('北纬')
    expect(place.name).toContain('116.4000')
  })

  it('uses BigDataCloud when Nominatim fails, and stops once a village is known', async () => {
    const fallback = await resolveAdministrativePlace(30, 118, {
      adapters: {
        nominatim: async () => {
          throw new Error('nominatim down')
        },
        bigDataCloud: async () => ({ town: '宏村镇', county: '黟县', city: '黄山市', province: '安徽省', country: '中国' }),
      },
    })
    expect(fallback).toMatchObject({ name: '宏村镇', precision: 'township' })

    let bigDataCalls = 0
    const village = await resolveAdministrativePlace(30, 118, {
      adapters: {
        nominatim: async () => ({ village: '宏村', town: '宏村镇', county: '黟县', city: '黄山市', province: '安徽省' }),
        bigDataCloud: async () => {
          bigDataCalls += 1
          return { city: '不该覆盖' }
        },
      },
    })
    expect(bigDataCalls).toBe(0)
    expect(village.name).toBe('宏村')
    expect(village.precision).toBe('village')
  })

  it('asks Nominatim for zoom 18 and keeps at least four decimal places', () => {
    const url = nominatimReverseUrl(30.004784, 117.9847312)
    expect(url).toContain('zoom=18')
    expect(url).toContain('accept-language=zh-CN')
    expect(url).toContain('lat=30.004784')
    expect(url).toContain('lon=117.984731')
    expect(bigDataCloudReverseUrl(30.004784, 117.9847312)).toContain('latitude=30.004784')
    expect(openMeteoForecastUrl(30.004784, 117.9847312)).toContain('latitude=30.004784')
    expect(SEARCH_DEBOUNCE_MS).toBeGreaterThanOrEqual(500)
  })
})

describe('geolocation attempts', () => {
  it('tries a high-accuracy fix before the coarse fallback', async () => {
    expect(GEO_ATTEMPTS[0]).toMatchObject({ enableHighAccuracy: true })
    expect(GEO_ATTEMPTS[0].timeout).toBeGreaterThanOrEqual(8_000)
    expect(GEO_ATTEMPTS[0].timeout).toBeLessThanOrEqual(10_000)
    expect(GEO_ATTEMPTS[1].enableHighAccuracy).toBe(false)
    const seen: boolean[] = []
    const coords = await tryPositionAttempts(async (options) => {
      seen.push(options.enableHighAccuracy === true)
      if (options.enableHighAccuracy) throw new Error('timeout')
      return { latitude: 30.0048, longitude: 117.9847 }
    })
    expect(seen).toEqual([true, false])
    expect(coords).toEqual({ latitude: 30.0048, longitude: 117.9847 })
  })
})

describe('place search merge', () => {
  it('keeps the result with the fuller administrative chain', () => {
    const merged = mergePlaceResults(
      [
        [{ name: '宏村', admin: '安徽 · 黄山市', country: '中国', latitude: 30.00361, longitude: 117.98167, precision: 'village' }],
        [{ name: '宏村', admin: '安徽省 · 黄山市 · 黟县', country: '中国', latitude: 30.004784, longitude: 117.984731, precision: 'village' }],
      ],
      '宏村',
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].admin).toBe('安徽省 · 黄山市 · 黟县')
    expect(merged[0].name).toBe('宏村')
  })
})
