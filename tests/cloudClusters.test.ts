import { describe, expect, it } from 'vitest'
import { buildCloudMarkers, classifyCluster, cloudGridPoints, driftBearing, hourIndexForStamp, limitBadges } from '../src/layers/cloudClusters'
import { cloudClusterTimes } from '../src/layers/tiles'
import { parseCloudGrid } from '../src/providers/openMeteo'

describe('cloud clusters', () => {
  it('steps Himawari infrared every 30 minutes across recent hours', () => {
    const stamps = cloudClusterTimes(new Date('2026-12-17T18:21:00Z'), 12)
    expect(stamps).toHaveLength(12)
    expect(stamps[11]).toBe('2026-12-17T17:00:00Z')
    expect(stamps[10]).toBe('2026-12-17T16:30:00Z')
    expect(new Date(stamps[11]).getTime() - new Date(stamps[0]).getTime()).toBe(11 * 30 * 60 * 1000)
  })

  it('names convective, high, and thick masses, and skips clear sky', () => {
    expect(classifyCluster({ cloud: 80, low: 60, high: 20, precip: 2, weatherCode: 95 })).toMatchObject({ kind: 'convective', label: '对流云团' })
    expect(classifyCluster({ cloud: 60, low: 10, high: 70, precip: 0, weatherCode: 3 })).toMatchObject({ kind: 'high', label: '高云覆盖' })
    expect(classifyCluster({ cloud: 82, low: 50, high: 40, precip: 0, weatherCode: 3 })).toMatchObject({ kind: 'thick', label: '厚云带' })
    expect(classifyCluster({ cloud: 48, low: 20, high: 20, precip: 0, weatherCode: 2 })?.label).toBeNull()
    expect(classifyCluster({ cloud: 10, low: 0, high: 5, precip: 0, weatherCode: 0 })).toBeNull()
  })

  it('points the drift arrow downwind and aligns a frame to the nearest hour', () => {
    expect(driftBearing(0)).toBe(180)
    expect(driftBearing(270)).toBe(90)
    const hours = [{ time: '2026-12-18T00:00:00.000Z' }, { time: '2026-12-18T01:00:00.000Z' }, { time: '2026-12-18T02:00:00.000Z' }]
    expect(hourIndexForStamp(hours, '2026-12-18T01:20:00Z')).toBe(1)
  })

  it('builds halos from a parsed grid and keeps only the strongest badges', () => {
    const parsed = parseCloudGrid(
      [
        {
          utc_offset_seconds: 28800,
          current: { temperature_2m: 4, cloud_cover: 90, wind_speed_10m: 20, wind_direction_10m: 0, pressure_msl: 1020, relative_humidity_2m: 80 },
          hourly: {
            time: ['2026-12-18T10:00'],
            cloud_cover: [90],
            cloud_cover_low: [70],
            cloud_cover_mid: [40],
            cloud_cover_high: [20],
            wind_speed_10m: [22],
            wind_direction_10m: [0],
            precipitation: [3],
            weather_code: [95],
          },
        },
      ],
      [{ id: 'wuhan', name: '武汉', regionId: 'central', latitude: 30.5, longitude: 114.3 }],
    )
    expect(parsed[0].current.pressure).toBe(1020)
    expect(parsed[0].hours[0].time).toBe('2026-12-18T02:00:00.000Z')
    const markers = buildCloudMarkers(parsed, '2026-12-18T02:10:00Z', Date.parse('2026-12-18T02:10:00Z'))
    expect(markers[0]).toMatchObject({ label: '对流云团', showArrow: true, driftBearing: 180 })
    const many = Array.from({ length: 8 }, (_, index) => ({
      ...(markers[0] as NonNullable<(typeof markers)[0]>),
      id: `c${index}`,
      cloud: 50 + index,
      label: '厚云带' as const,
    }))
    expect(limitBadges(many, 6).filter((marker) => marker.label)).toHaveLength(6)
  })

  it('adds the current place when it is far from the anchor cities', () => {
    const points = cloudGridPoints({ name: '拉萨', latitude: 29.65, longitude: 91.1 })
    expect(points.some((point) => point.id === 'here' && point.name === '拉萨')).toBe(true)
    expect(cloudGridPoints({ name: '北京', latitude: 39.9, longitude: 116.4 }).some((point) => point.id === 'here')).toBe(false)
  })
})
