import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  FRAME_CROSSFADE_MS,
  FRAME_LOAD_TIMEOUT_MS,
  frameLoadState,
  frameMountIndexes,
  handoffAction,
  isReplacementErrorTile,
  canAdvancePlayback,
  type MapFrame,
} from '@/layers/framePlayback'
import { MAP_ZOOM_MAX, TRANSPARENT_TILE } from '@/layers/tiles'

interface TileRecord {
  el?: HTMLElement
  loaded?: number
}

interface LoadStats {
  ok: number
  bad: number
  settled: boolean
}

/**
 * Persistent tile layers for the frames in the active window.
 * The shown frame stays up until the next real tiles have loaded; failed frames are skipped.
 * `lookahead < 0` mounts every frame. Radar passes a small lookahead so it does not request the whole catalog at once.
 */
export function FramePool({
  frames,
  index,
  opacity,
  playing,
  maxNativeZoom,
  className,
  zIndex,
  lookahead = -1,
  keepBuffer = 4,
  onIndex,
  onShown,
  onExhausted,
}: {
  frames: MapFrame[]
  index: number
  opacity: number
  playing: boolean
  maxNativeZoom: number
  className?: string
  zIndex: number
  lookahead?: number
  keepBuffer?: number
  onIndex: (index: number) => void
  onShown: (key: string) => void
  onExhausted?: () => void
}) {
  const map = useMap()
  const layersRef = useRef<Map<string, L.TileLayer>>(new Map())
  const statsRef = useRef<Map<string, LoadStats>>(new Map())
  const bornRef = useRef<Map<string, number>>(new Map())
  const shownRef = useRef<string | null>(null)
  const waitersRef = useRef<Set<() => void>>(new Set())
  const fadeTimer = useRef(0)
  const skipsRef = useRef(0)
  const exhaustedRef = useRef(false)
  const framesRef = useRef(frames)
  const opacityRef = useRef(opacity)
  const onIndexRef = useRef(onIndex)
  const onShownRef = useRef(onShown)
  const onExhaustedRef = useRef(onExhausted)
  const playingRef = useRef(playing)
  const zIndexRef = useRef(zIndex)
  const lookaheadRef = useRef(lookahead)
  const syncRef = useRef<() => void>(() => {})
  framesRef.current = frames
  opacityRef.current = opacity
  onIndexRef.current = onIndex
  onShownRef.current = onShown
  onExhaustedRef.current = onExhausted
  playingRef.current = playing
  zIndexRef.current = zIndex
  lookaheadRef.current = lookahead
  const frameKey = frames.map((frame) => frame.url).join('|')

  const notify = () => {
    for (const waiter of waitersRef.current) waiter()
  }

  const destroyLayer = (url: string) => {
    const layer = layersRef.current.get(url)
    if (!layer) return
    layer.off('load')
    layer.off('loading')
    layer.off('tileload')
    layer.off('tileerror')
    map.removeLayer(layer)
    layersRef.current.delete(url)
    statsRef.current.delete(url)
    bornRef.current.delete(url)
  }

  const ensureLayer = (url: string) => {
    if (layersRef.current.has(url)) return
    const stats: LoadStats = { ok: 0, bad: 0, settled: false }
    statsRef.current.set(url, stats)
    bornRef.current.set(url, performance.now())
    const layer = L.tileLayer(url, {
      opacity: 0,
      maxNativeZoom,
      maxZoom: MAP_ZOOM_MAX,
      updateWhenZooming: false,
      updateWhenIdle: true,
      keepBuffer,
      detectRetina: false,
      errorTileUrl: TRANSPARENT_TILE,
      className: ['overlay-frame', className].filter(Boolean).join(' '),
      zIndex,
    })
    layer.on('loading', () => {
      stats.ok = 0
      stats.bad = 0
      stats.settled = false
    })
    layer.on('tileload', (event) => {
      const tile = (event as { tile?: HTMLImageElement }).tile
      if (isReplacementErrorTile(tile?.currentSrc || tile?.src)) return
      stats.ok += 1
    })
    layer.on('tileerror', () => {
      stats.bad += 1
    })
    layer.on('load', () => {
      stats.settled = true
      notify()
    })
    layersRef.current.set(url, layer)
    layer.addTo(map)
  }

  const wantedUrls = () => {
    const list = framesRef.current
    const product = new Set(list.map((frame) => frame.url))
    const shown = shownRef.current
    if (shown && !product.has(shown)) shownRef.current = null
    const safe = list.length ? Math.min(Math.max(index, 0), list.length - 1) : 0
    const indexes = new Set(frameMountIndexes(list.length, safe, lookaheadRef.current))
    if (shownRef.current) {
      const shownIndex = list.findIndex((frame) => frame.url === shownRef.current)
      if (shownIndex >= 0) indexes.add(shownIndex)
    }
    return list.filter((_, item) => indexes.has(item)).map((frame) => frame.url)
  }

  const syncLayers = () => {
    const urls = wantedUrls()
    const want = new Set(urls)
    for (const url of urls) ensureLayer(url)
    for (const [url, layer] of layersRef.current) {
      if (want.has(url) || url === shownRef.current) continue
      if ((layer.options.opacity ?? 0) > 0) continue
      destroyLayer(url)
    }
  }
  syncRef.current = syncLayers

  const reveal = (url: string) => {
    const incoming = layersRef.current.get(url)
    if (!incoming) return
    window.clearTimeout(fadeTimer.current)
    const outgoingId = shownRef.current
    const outgoing = outgoingId && outgoingId !== url ? layersRef.current.get(outgoingId) : undefined
    solidify(incoming)
    incoming.bringToFront()
    incoming.setZIndex(zIndexRef.current + 2)
    incoming.setOpacity(opacityRef.current)
    incoming.getContainer()?.setAttribute('data-frame-shown', 'true')
    shownRef.current = url
    skipsRef.current = 0
    exhaustedRef.current = false
    const spec = framesRef.current.find((frame) => frame.url === url)
    if (spec) onShownRef.current(spec.key)
    if (!outgoing) {
      syncRef.current()
      return
    }
    outgoing.setZIndex(zIndexRef.current + 1)
    fadeTimer.current = window.setTimeout(() => {
      if (shownRef.current !== url) return
      outgoing.setOpacity(0)
      outgoing.setZIndex(zIndexRef.current)
      outgoing.getContainer()?.removeAttribute('data-frame-shown')
      syncRef.current()
    }, FRAME_CROSSFADE_MS)
  }

  useEffect(() => {
    return () => {
      window.clearTimeout(fadeTimer.current)
      for (const url of [...layersRef.current.keys()]) destroyLayer(url)
      shownRef.current = null
      skipsRef.current = 0
    }
    // Recreate the pool when the catalog or the layer styling changes. Index slides are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, map, maxNativeZoom, className, zIndex, keepBuffer])

  useEffect(() => {
    syncLayers()
    // syncLayers reads the latest frames, index, and shown url from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, index, lookahead, map, maxNativeZoom, className, zIndex, keepBuffer])

  useEffect(() => {
    for (const layer of layersRef.current.values()) {
      if ((layer.options.opacity ?? 0) > 0) layer.setOpacity(opacity)
    }
  }, [opacity])

  useEffect(() => {
    const list = framesRef.current
    if (!list.length) return
    const safe = Math.min(Math.max(index, 0), list.length - 1)
    const target = list[safe]
    if (!target) return
    if (shownRef.current === target.url) {
      layersRef.current.get(target.url)?.setOpacity(opacityRef.current)
      return
    }
    let cancelled = false
    const started = performance.now()
    const tryShow = () => {
      if (cancelled || shownRef.current === target.url) return
      const stats = statsRef.current.get(target.url) ?? { ok: 0, bad: 0, settled: false }
      const age = performance.now() - (bornRef.current.get(target.url) ?? started)
      const waited = Math.max(performance.now() - started, age >= FRAME_LOAD_TIMEOUT_MS ? age : 0)
      const action = handoffAction({
        state: frameLoadState(stats.ok, stats.bad, stats.settled),
        elapsedMs: waited,
      })
      if (action === 'wait') return
      if (action === 'skip') {
        skipsRef.current += 1
        if (skipsRef.current >= list.length) {
          if (!exhaustedRef.current) {
            exhaustedRef.current = true
            onExhaustedRef.current?.()
          }
          return
        }
        if (playingRef.current) {
          onIndexRef.current((safe + 1) % list.length)
          return
        }
        const shownIndex = list.findIndex((frame) => frame.url === shownRef.current)
        if (shownIndex >= 0 && shownIndex !== safe) {
          skipsRef.current = 0
          onIndexRef.current(shownIndex)
          return
        }
        onIndexRef.current((safe - 1 + list.length) % list.length)
        return
      }
      reveal(target.url)
    }
    const timer = window.setInterval(tryShow, 40)
    waitersRef.current.add(tryShow)
    tryShow()
    return () => {
      cancelled = true
      window.clearInterval(timer)
      waitersRef.current.delete(tryShow)
    }
    // reveal follows the requested index for this catalog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, frameKey])

  useEffect(() => {
    if (!playing) return
    const list = framesRef.current
    if (list.length < 2) return
    const safe = Math.min(Math.max(index, 0), list.length - 1)
    const current = list[safe]
    const next = list[(safe + 1) % list.length]
    if (!current || !next) return
    let cancelled = false
    let shownAt = 0
    const tick = () => {
      if (cancelled) return true
      const currentShown = shownRef.current === current.url
      if (currentShown && shownAt === 0) shownAt = performance.now()
      const elapsedSinceShown = currentShown ? performance.now() - shownAt : 0
      const nextStats = statsRef.current.get(next.url)
      const nextState = frameLoadState(nextStats?.ok ?? 0, nextStats?.bad ?? 0, nextStats?.settled ?? false)
      return canAdvancePlayback({
        currentShown,
        elapsedSinceShownMs: elapsedSinceShown,
        nextLoaded: nextState === 'ready',
        nextFailed: nextState === 'failed',
      })
    }
    const timer = window.setInterval(() => {
      if (!tick()) return
      window.clearInterval(timer)
      waitersRef.current.delete(tick)
      if (!cancelled && shownRef.current === current.url) onIndexRef.current((safe + 1) % list.length)
    }, 40)
    waitersRef.current.add(tick)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      waitersRef.current.delete(tick)
    }
  }, [playing, index, frameKey])

  return null
}

function solidify(layer: L.TileLayer) {
  const tiles = (layer as L.TileLayer & { _tiles?: Record<string, TileRecord> })._tiles
  if (!tiles) return
  for (const tile of Object.values(tiles)) {
    if (!tile.loaded || !tile.el) continue
    tile.el.style.opacity = '1'
  }
}
