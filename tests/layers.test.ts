import { describe, expect, it } from 'vitest'
import {
  BASEMAP_CHOICES,
  RAIN_MAX_NATIVE_ZOOM,
  SATELLITE,
  basemapFor,
  gibsTileTemplate,
  freshRadarFrames,
  MAP_ZOOM_MAX,
  rainFramesFromMaps,
  rainViewerTileTemplate,
  daytimeVisibleTimes,
  isBeijingVisibleDay,
  cloudClusterTimes,
  recentSatelliteTimes,
  windyUrl,
} from '../src/layers/tiles'

describe('layer urls', () => {
  it('builds Himawari tiles with the verified matrix sets and y/x order', () => {
    expect(SATELLITE.vis.tileMatrixSet).toBe('GoogleMapsCompatible_Level7')
    expect(SATELLITE.vis.maxNativeZoom).toBe(7)
    const visible = gibsTileTemplate(SATELLITE.vis, 'default')
    expect(visible).toContain('/Himawari_AHI_Band3_Red_Visible_1km/default/default/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png')
    expect(visible).not.toContain('Level6')
    expect(SATELLITE.ir.maxNativeZoom).toBe(6)
    expect(gibsTileTemplate(SATELLITE.ir, '2026-12-17T17:10:00Z')).toContain('GoogleMapsCompatible_Level6/{z}/{y}/{x}.png')
    expect(SATELLITE.airmass.maxNativeZoom).toBe(6)
    expect(SATELLITE.truecolor.ext).toBe('jpg')
    expect(SATELLITE.cloud.layer).toBe('Himawari_AHI_Band13_Clean_Infrared')
    expect(SATELLITE.cloud.tileMatrixSet).toBe('GoogleMapsCompatible_Level6')
    expect(SATELLITE.cloud.maxNativeZoom).toBe(6)
    expect(cloudClusterTimes(new Date('2026-12-17T18:21:00Z'), 12)).toHaveLength(12)
    expect(SATELLITE.truecolor.maxNativeZoom).toBe(9)
    expect(gibsTileTemplate(SATELLITE.truecolor, '2026-12-17')).toContain('VIIRS_NOAA20_CorrectedReflectance_TrueColor')
    expect(gibsTileTemplate(SATELLITE.truecolor, '2026-12-17')).toContain('{z}/{y}/{x}.jpg')
  })

  it('keeps RainViewer at native zoom 7 and ignores empty nowcast', () => {
    expect(RAIN_MAX_NATIVE_ZOOM).toBe(7)
    expect(rainViewerTileTemplate('https://tilecache.rainviewer.com', '/v2/radar/abc')).toBe(
      'https://tilecache.rainviewer.com/v2/radar/abc/256/{z}/{x}/{y}/2/1_1.png',
    )
    const frames = rainFramesFromMaps({
      host: 'https://tilecache.rainviewer.com',
      radar: { past: [{ time: 100, path: '/v2/radar/abc' }] },
    })
    expect(frames).toHaveLength(1)
    expect(frames[0].url).toContain('/256/{z}/{x}/{y}/2/1_1.png')
    expect(frames[0].url).not.toContain('/512/')
    expect(MAP_ZOOM_MAX).toBeGreaterThan(12)
    expect(MAP_ZOOM_MAX).toBeGreaterThan(RAIN_MAX_NATIVE_ZOOM)
    const now = Date.parse('2026-12-17T21:40:00Z')
    const at = (iso: string) => Date.parse(iso) / 1000
    const fresh = freshRadarFrames(
      [
        { time: at('2026-12-17T21:40:00Z'), url: 'new' },
        { time: at('2026-12-17T19:50:00Z'), url: 'recent' },
        { time: at('2026-12-17T17:00:00Z'), url: 'stale' },
        { time: at('2026-12-17T22:10:00Z'), url: 'future' },
      ],
      now,
    )
    expect(fresh.map((frame) => frame.url)).toEqual(['new', 'recent'])
  })

  it('pairs the standard basemap with the theme and never uses blocked OSM or keyed CARTO tiles', () => {
    expect(basemapFor('standard', 'light').urls[0]).toContain('World_Street_Map')
    expect(basemapFor('standard', 'dark').urls.join(' ')).toContain('World_Dark_Gray')
    expect(basemapFor('carto', 'dark').urls.join(' ')).toContain('World_Dark_Gray')
    for (const choice of BASEMAP_CHOICES) {
      for (const theme of ['light', 'dark'] as const) {
        const style = basemapFor(choice.id, theme)
        for (const url of style.urls) {
          expect(url.startsWith('https://')).toBe(true)
          expect(url).not.toContain('tile.openstreetmap.org')
          expect(url).not.toContain('basemaps.cartocdn.com')
        }
      }
    }
    expect(basemapFor('esri-street', 'light').urls[0]).toContain('/tile/{z}/{y}/{x}')
    expect(basemapFor('amap', 'light').note).toContain('GCJ-02')
  })

  it('builds a Windy deep link and 10-minute satellite stamps', () => {
    expect(windyUrl(39.9042, 116.4074, 8.4)).toBe('https://www.windy.com/?39.9042,116.4074,8')
    const times = recentSatelliteTimes(new Date('2026-12-17T18:21:00Z'), 8, 80, 10)
    expect(times[0]).toBe('2026-12-17T15:50:00Z')
    expect(times[7]).toBe('2026-12-17T17:00:00Z')
  })

  it('picks Beijing daytime frames for Himawari visible, including at night', () => {
    expect(isBeijingVisibleDay(new Date('2026-12-17T00:00:00Z'))).toBe(true)
    expect(isBeijingVisibleDay(new Date('2026-12-17T08:00:00Z'))).toBe(true)
    expect(isBeijingVisibleDay(new Date('2026-12-17T08:10:00Z'))).toBe(false)
    expect(isBeijingVisibleDay(new Date('2026-12-16T23:50:00Z'))).toBe(false)
    const night = new Date('2026-12-17T18:21:00Z')
    const daytime = daytimeVisibleTimes(night, 8)
    const recent = recentSatelliteTimes(night, 8)
    expect(daytime).toEqual([
      '2026-12-17T06:50:00Z',
      '2026-12-17T07:00:00Z',
      '2026-12-17T07:10:00Z',
      '2026-12-17T07:20:00Z',
      '2026-12-17T07:30:00Z',
      '2026-12-17T07:40:00Z',
      '2026-12-17T07:50:00Z',
      '2026-12-17T08:00:00Z',
    ])
    expect(daytime.every((stamp) => isBeijingVisibleDay(new Date(stamp)))).toBe(true)
    expect(daytime).not.toEqual(recent)
    const noon = new Date('2026-12-17T04:00:00Z')
    expect(daytimeVisibleTimes(noon, 8)).toEqual(recentSatelliteTimes(noon, 8))
  })
})
