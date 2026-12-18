import { gibsTileTemplate, type SatelliteLayer } from '@/layers/tiles'

/** How long a frame stays on screen once it is the visible one. */
export const FRAME_DWELL_MS = 800
/** Give up waiting for tiles so a slow network cannot freeze playback. */
export const FRAME_LOAD_TIMEOUT_MS = 4500
/** Incoming frame is opaque before the outgoing frame is hidden. */
export const FRAME_CROSSFADE_MS = 150

export interface MapFrame {
  key: string
  url: string
}

export function framesFromTemplates(items: MapFrame[]): MapFrame[] {
  const seen = new Set<string>()
  const frames: MapFrame[] = []
  for (const item of items) {
    if (!item.url || seen.has(item.url)) continue
    seen.add(item.url)
    frames.push(item)
  }
  return frames
}

export function overlayFrames(input: {
  radarOn: boolean
  radar: Array<{ time: number; url: string }>
  satellite: SatelliteLayer | null
  times: string[]
}): MapFrame[] {
  if (input.radarOn) {
    return framesFromTemplates(input.radar.map((frame) => ({ key: String(frame.time), url: frame.url })))
  }
  if (!input.satellite) return []
  const layer = input.satellite
  return framesFromTemplates(
    input.times
      .filter((time) => time && time !== 'default')
      .map((time) => ({ key: time, url: gibsTileTemplate(layer, time) })),
  )
}

export function isUsableTileResponse(status: number, contentType: string | null, contentLength: number | null): boolean {
  if (status < 200 || status >= 300) return false
  if (contentLength === 0) return false
  if (contentType && !contentType.includes('image') && !contentType.includes('octet-stream')) return false
  return true
}

export type RevealDecision = 'wait' | 'reveal'

/**
 * Playback may move on only after the frame has been up for the dwell time.
 * A frame that is still downloading holds the clock until the timeout.
 */
export function revealDecision(input: { elapsedMs: number; loaded: boolean; dwellMs?: number; timeoutMs?: number }): RevealDecision {
  const dwell = input.dwellMs ?? FRAME_DWELL_MS
  const timeout = input.timeoutMs ?? FRAME_LOAD_TIMEOUT_MS
  if (input.elapsedMs >= timeout) return 'reveal'
  if (input.loaded && input.elapsedMs >= dwell) return 'reveal'
  return 'wait'
}

/** True once the current frame is actually on screen and the next one may replace it. */
export function canAdvancePlayback(input: {
  currentShown: boolean
  elapsedSinceShownMs: number
  nextLoaded: boolean
  nextFailed?: boolean
  dwellMs?: number
  timeoutMs?: number
}): boolean {
  if (!input.currentShown) return false
  const dwell = input.dwellMs ?? FRAME_DWELL_MS
  if (input.nextFailed && input.elapsedSinceShownMs >= dwell) return true
  return (
    revealDecision({
      elapsedMs: input.elapsedSinceShownMs,
      loaded: input.nextLoaded,
      dwellMs: input.dwellMs,
      timeoutMs: input.timeoutMs,
    }) === 'reveal'
  )
}

/**
 * Indexes to keep mounted: the requested frame, the one before it, and `ahead` upcoming frames.
 * The window wraps, so playback can move from the last frame back to the first without a cold start.
 * `ahead < 0` means every frame.
 */
export function frameMountIndexes(count: number, index: number, ahead: number): number[] {
  if (count <= 0) return []
  if (ahead < 0 || ahead >= count - 1) return Array.from({ length: count }, (_, item) => item)
  const safe = ((index % count) + count) % count
  const picked = new Set<number>([safe, (safe - 1 + count) % count])
  const steps = Math.max(0, ahead)
  for (let step = 1; step <= steps; step += 1) picked.add((safe + step) % count)
  return [...picked].sort((left, right) => left - right)
}

export type FrameLoadState = 'loading' | 'ready' | 'failed'

/** A frame is ready only after a real tile arrives. An all-error frame must not count as loaded. */
export function frameLoadState(ok: number, bad: number, settled: boolean): FrameLoadState {
  if (ok > 0) return 'ready'
  if (settled && bad > 0) return 'failed'
  return 'loading'
}

export type HandoffAction = 'wait' | 'reveal' | 'skip'

export function handoffAction(input: { state: FrameLoadState; elapsedMs: number; timeoutMs?: number }): HandoffAction {
  if (input.state === 'ready') return 'reveal'
  if (input.state === 'failed') return 'skip'
  if (input.elapsedMs >= (input.timeoutMs ?? FRAME_LOAD_TIMEOUT_MS)) return 'reveal'
  return 'wait'
}

const ERROR_TILE_MARK = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ'

/** The transparent stand-in used when a tile 404s. Its later load event is not a real tile. */
export function isReplacementErrorTile(src: string | null | undefined): boolean {
  if (!src) return false
  return src.includes(ERROR_TILE_MARK)
}

/** Both frames stay at the target opacity while the new one sits on top. */
export function crossfadeOpacities(targetOpacity: number): { incoming: number; outgoing: number } {
  return { incoming: targetOpacity, outgoing: targetOpacity }
}

export function settledOpacities(targetOpacity: number): { incoming: number; outgoing: number } {
  return { incoming: targetOpacity, outgoing: 0 }
}
