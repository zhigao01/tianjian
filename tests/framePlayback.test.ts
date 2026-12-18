import { describe, expect, it } from 'vitest'
import { SATELLITE, recentDailyDates, daytimeVisibleTimes, isBeijingVisibleDay } from '../src/layers/tiles'
import {
  canAdvancePlayback,
  crossfadeOpacities,
  frameLoadState,
  frameMountIndexes,
  framesFromTemplates,
  handoffAction,
  isReplacementErrorTile,
  isUsableTileResponse,
  overlayFrames,
  revealDecision,
  settledOpacities,
} from '../src/layers/framePlayback'
import { TRANSPARENT_TILE } from '../src/layers/tiles'

describe('frame playback', () => {
  it('holds the visible frame until dwell and the next tiles are ready', () => {
    expect(revealDecision({ elapsedMs: 100, loaded: true })).toBe('wait')
    expect(revealDecision({ elapsedMs: 800, loaded: true })).toBe('reveal')
    expect(revealDecision({ elapsedMs: 800, loaded: false })).toBe('wait')
    expect(revealDecision({ elapsedMs: 4500, loaded: false })).toBe('reveal')
    expect(canAdvancePlayback({ currentShown: false, elapsedSinceShownMs: 2000, nextLoaded: true })).toBe(false)
    expect(canAdvancePlayback({ currentShown: true, elapsedSinceShownMs: 200, nextLoaded: true })).toBe(false)
    expect(canAdvancePlayback({ currentShown: true, elapsedSinceShownMs: 800, nextLoaded: false })).toBe(false)
    expect(canAdvancePlayback({ currentShown: true, elapsedSinceShownMs: 800, nextLoaded: true })).toBe(true)
    expect(canAdvancePlayback({ currentShown: true, elapsedSinceShownMs: 100, nextLoaded: false, nextFailed: true })).toBe(false)
    expect(canAdvancePlayback({ currentShown: true, elapsedSinceShownMs: 800, nextLoaded: false, nextFailed: true })).toBe(true)
  })

  it('keeps the outgoing frame opaque until the crossfade settles', () => {
    expect(crossfadeOpacities(0.7)).toEqual({ incoming: 0.7, outgoing: 0.7 })
    expect(settledOpacities(0.7)).toEqual({ incoming: 0.7, outgoing: 0 })
  })

  it('drops blank, duplicate, and default frame urls', () => {
    const frames = overlayFrames({
      radarOn: false,
      radar: [],
      satellite: SATELLITE.ir,
      times: ['2026-12-17T16:00:00Z', '2026-12-17T16:00:00Z', 'default', ''],
    })
    expect(frames).toHaveLength(1)
    expect(frames[0].url).toContain('2026-12-17T16:00:00Z')
    expect(frames[0].url).not.toBe(overlayFrames({
      radarOn: false,
      radar: [],
      satellite: SATELLITE.vis,
      times: ['2026-12-17T16:00:00Z'],
    })[0]?.url)
    const radar = framesFromTemplates([
      { key: '1', url: 'https://tilecache.rainviewer.com/a/{z}/{x}/{y}.png' },
      { key: '2', url: 'https://tilecache.rainviewer.com/a/{z}/{x}/{y}.png' },
      { key: '3', url: '' },
    ])
    expect(radar.map((frame) => frame.key)).toEqual(['1'])
  })

  it('rejects empty or non-image tile responses', () => {
    expect(isUsableTileResponse(200, 'image/png', 1200)).toBe(true)
    expect(isUsableTileResponse(200, 'image/jpeg', null)).toBe(true)
    expect(isUsableTileResponse(404, 'image/png', 20)).toBe(false)
    expect(isUsableTileResponse(200, 'text/html', 40)).toBe(false)
    expect(isUsableTileResponse(200, 'image/png', 0)).toBe(false)
  })

  it('never builds a future or same-day VIIRS frame, or a night visible frame', () => {
    const dates = recentDailyDates(new Date('2026-12-17T18:21:00Z'), 6)
    expect(dates).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'])
    expect(dates).not.toContain('2026-12-17')
    const visible = daytimeVisibleTimes(new Date('2026-12-17T18:21:00Z'), 8)
    expect(visible.length).toBeGreaterThan(0)
    expect(visible.every((stamp) => isBeijingVisibleDay(new Date(stamp)))).toBe(true)
    const truecolor = overlayFrames({ radarOn: false, radar: [], satellite: SATELLITE.truecolor, times: dates })
    expect(truecolor.every((frame) => !frame.url.includes('/2026-12-17/') && !frame.url.includes('/2026-12-18/'))).toBe(true)
  })

  it('preloads a short radar window instead of every frame, and skips a frame whose tiles all failed', () => {
    expect(frameMountIndexes(13, 12, 2)).toEqual([0, 1, 11, 12])
    expect(frameMountIndexes(13, 12, 2)).toHaveLength(4)
    expect(frameMountIndexes(8, 3, -1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(frameLoadState(0, 4, true)).toBe('failed')
    expect(frameLoadState(2, 1, true)).toBe('ready')
    expect(frameLoadState(0, 0, true)).toBe('loading')
    expect(handoffAction({ state: 'failed', elapsedMs: 20 })).toBe('skip')
    expect(handoffAction({ state: 'loading', elapsedMs: 800 })).toBe('wait')
    expect(handoffAction({ state: 'loading', elapsedMs: 4500 })).toBe('reveal')
    expect(handoffAction({ state: 'ready', elapsedMs: 10 })).toBe('reveal')
    expect(isReplacementErrorTile(TRANSPARENT_TILE)).toBe(true)
    expect(isReplacementErrorTile('https://tilecache.rainviewer.com/v2/radar/abc/256/4/6/13/2/1_1.png')).toBe(false)
  })
})