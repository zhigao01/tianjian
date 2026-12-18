import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FramePool } from '@/components/map/FramePool'
import { overlayFrames } from '@/layers/framePlayback'
import { BASEMAP_CHOICES, MAP_ZOOM_MAX, RADAR_KEEP_BUFFER, RADAR_LOOKAHEAD, RAIN_MAX_NATIVE_ZOOM, SATELLITE, basemapFor, owmTileTemplate, windyUrl, type SatelliteId } from '@/layers/tiles'
import { useRadarFrames, useSatelliteFrames } from '@/hooks/useForecast'
import { useResolvedTheme } from '@/hooks/useTheme'
import { resolveAdministrativePlace } from '@/geo/reverseGeocode'
import { useAppStore } from '@/store/useAppStore'
import type { Place } from '@/types/weather'
import { CloudField } from '@/components/map/CloudField'
import { cn } from '@/lib/cn'

interface PlaybackValue {
  playing: boolean
  setPlaying: (playing: boolean) => void
  radarIndex: number
  satIndex: number
  setRadarIndex: (index: number | ((current: number) => number)) => void
  setSatIndex: (index: number | ((current: number) => number)) => void
  saveData: boolean
}

const PlaybackContext = createContext<PlaybackValue | null>(null)
const MapHandleContext = createContext<L.Map | null>(null)
const InspectContext = createContext<(place: Place) => void>(() => {})

function usePlayback() {
  const value = useContext(PlaybackContext)
  if (!value) throw new Error('playback missing')
  return value
}

function markerIcon(name: string) {
  const safe = name.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
  return L.divIcon({
    className: 'place-pin',
    html: `<div class="pin-stack"><span class="pin-label">${safe}</span><span class="pin-dot"></span></div>`,
    iconSize: [160, 44],
    iconAnchor: [80, 37],
  })
}

export function MapExperience({ active }: { active: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [radarIndex, setRadarIndex] = useState(0)
  const [satIndex, setSatIndex] = useState(0)
  const [map, setMap] = useState<L.Map | null>(null)
  const [inspect, setInspect] = useState<Place | null>(null)
  const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const product = radarOn ? 'radar' : satellite ?? 'none'
  useEffect(() => {
    setPlaying(false)
  }, [product])
  const value: PlaybackValue = { playing, setPlaying, radarIndex, satIndex, setRadarIndex, setSatIndex, saveData }
  useEffect(() => {
    if (!active) setInspect(null)
  }, [active])
  const place = useAppStore((state) => state.place)
  return (
    <PlaybackContext.Provider value={value}>
      <MapHandleContext.Provider value={map}>
        <InspectContext.Provider value={setInspect}>
          <MapPage active={active} onMap={setMap} marker={inspect ?? place} inspect={inspect} onCloseInspect={() => setInspect(null)} />
        </InspectContext.Provider>
      </MapHandleContext.Provider>
    </PlaybackContext.Provider>
  )
}

function MapCanvas({ onMap, active, marker }: { onMap: (map: L.Map) => void; active: boolean; marker: Place }) {
  const place = useAppStore((state) => state.place)
  const theme = useResolvedTheme()
  const basemap = useAppStore((state) => state.basemap)
  const style = basemapFor(basemap, theme)
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const radarOpacity = useAppStore((state) => state.radarOpacity)
  const satelliteOpacity = useAppStore((state) => state.satelliteOpacity)
  const owmLayer = useAppStore((state) => state.owmLayer)
  const owmKey = useAppStore((state) => state.apiKeys.owm)
  const radar = useRadarFrames(radarOn)
  const frames = useSatelliteFrames(satellite)
  const playback = usePlayback()
  const [shownStamp, setShownStamp] = useState<string | null>(null)
  const layer = satellite ? SATELLITE[satellite] : null
  const overlay = overlayFrames({
    radarOn,
    radar: radar.data ?? [],
    satellite: layer,
    times: frames.data ?? [],
  })
  const overlayIndex = radarOn ? playback.radarIndex : playback.satIndex
  const pin = useMemo(() => markerIcon(marker.name), [marker.name])

  return (
    <MapContainer center={[place.latitude, place.longitude]} zoom={8} minZoom={3} maxZoom={MAP_ZOOM_MAX} zoomControl={false} attributionControl={false} fadeAnimation={false} className="absolute inset-0 z-0">
      <MapBridge onMap={onMap} />
      {style.urls.map((url, index) => (
        <TileLayer
          key={url}
          url={url}
          {...(style.subdomains ? { subdomains: style.subdomains } : {})}
          maxZoom={19}
          zIndex={index + 1}
        />
      ))}
      {overlay.length > 0 && (
        <FramePool
          frames={overlay}
          index={overlayIndex}
          opacity={radarOn ? radarOpacity : satelliteOpacity}
          playing={playback.playing}
          maxNativeZoom={radarOn ? RAIN_MAX_NATIVE_ZOOM : (layer?.maxNativeZoom ?? 6)}
          className={!radarOn && layer?.id === 'cloud' ? 'gibs-cloud' : undefined}
          zIndex={radarOn ? 30 : 20}
          lookahead={radarOn ? RADAR_LOOKAHEAD : -1}
          keepBuffer={radarOn ? RADAR_KEEP_BUFFER : 4}
          onIndex={(next) => {
            if (radarOn) playback.setRadarIndex(next)
            else playback.setSatIndex(next)
          }}
          onShown={setShownStamp}
          onExhausted={() => {
            playback.setPlaying(false)
            useAppStore.getState().pushToast(radarOn ? '降水雷达这一组画面没有加载出来' : '云图这一组画面没有加载出来')
          }}
        />
      )}
      {owmKey && owmLayer !== 'none' && (
        <TileLayer
          key={owmLayer}
          url={owmTileTemplate(owmLayer === 'clouds' ? 'clouds_new' : 'precipitation_new', owmKey)}
          opacity={0.62}
          maxZoom={10}
          updateWhenIdle
          keepBuffer={1}
          detectRetina={false}
          zIndex={25}
        />
      )}
      {satellite === 'cloud' && <CloudField stamp={shownStamp} opacity={satelliteOpacity} />}
      <Marker position={[marker.latitude, marker.longitude]} icon={pin} interactive={false} />
      <Navigator />
      <ClickToInspect />
      <Resizer active={active} />
    </MapContainer>
  )
}

function MapBridge({ onMap }: { onMap: (map: L.Map) => void }) {
  const map = useMap()
  useEffect(() => {
    onMap(map)
  }, [map, onMap])
  return null
}

function Navigator() {
  const map = useMap()
  const place = useAppStore((state) => state.place)
  const focus = useAppStore((state) => state.mapFocus)
  const seenPlace = useRef<string | null>(null)
  useEffect(() => {
    if (!focus) return
    map.flyTo([focus.lat, focus.lon], focus.zoom, { duration: 0.85 })
  }, [focus, map])
  useEffect(() => {
    const key = `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`
    if (seenPlace.current == null || seenPlace.current === key) {
      seenPlace.current = key
      return
    }
    seenPlace.current = key
    const zoom = place.precision === 'village' || place.precision === 'township' ? 13 : place.precision === 'county' ? 11 : Math.max(map.getZoom(), 8)
    map.flyTo([place.latitude, place.longitude], zoom, { duration: 0.7 })
  }, [map, place.latitude, place.longitude, place.precision])
  return null
}

function ClickToInspect() {
  const setInspect = useContext(InspectContext)
  const setMenu = useAppStore((state) => state.setMenu)
  const request = useRef(0)
  useMapEvents({
    click(event) {
      setMenu(null)
      const id = request.current + 1
      request.current = id
      const { lat, lng } = event.latlng
      const pending: Place = { name: '正在识别这个点', latitude: lat, longitude: lng, precision: 'coordinate' }
      setInspect(pending)
      const keys = useAppStore.getState().apiKeys
      void resolveAdministrativePlace(lat, lng, {
        qweatherKey: keys.qweather,
        qweatherHost: keys.qweatherHost,
        amapKey: keys.amap,
      }).then((place) => {
        if (request.current !== id) return
        setInspect({ ...place, latitude: lat, longitude: lng })
      })
    },
  })
  return null
}

function Resizer({ active }: { active: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!active) return
    const update = () => map.invalidateSize()
    const timers = [0, 320, 480].map((delay) => window.setTimeout(update, delay))
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      timers.forEach((id) => window.clearTimeout(id))
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [map, active])
  return null
}

function MapPage({
  active,
  onMap,
  marker,
  inspect,
  onCloseInspect,
}: {
  active: boolean
  onMap: (map: L.Map) => void
  marker: Place
  inspect: Place | null
  onCloseInspect: () => void
}) {
  const place = useAppStore((state) => state.place)
  const map = useContext(MapHandleContext)
  const [zoom, setZoom] = useState(7)
  useEffect(() => {
    if (!map) return
    const sync = () => setZoom(map.getZoom())
    sync()
    map.on('zoomend', sync)
    return () => {
      map.off('zoomend', sync)
    }
  }, [map])
  return (
    <div className="flex h-full flex-col" style={{ paddingTop: 'max(8px, var(--sat))', paddingBottom: 'max(8px, var(--sab))' }}>
      <header className="relative z-30 flex items-center justify-between gap-3 px-3 pb-2">
        <button type="button" data-testid="close-map" className="h-11 rounded-full px-3 text-sm text-[#3f3a34] dark:text-[#e7e3da]" onClick={() => useAppStore.getState().setMapOpen(false)}>
          返回预报
        </button>
        <a
          className="inline-flex h-10 items-center rounded-full border border-black/10 px-3 text-sm text-[#6d675f] dark:border-white/15 dark:text-[#c9c3b8]"
          href={windyUrl(place.latitude, place.longitude, zoom)}
          target="_blank"
          rel="noreferrer"
        >
          Windy
        </a>
      </header>
      <section
        data-testid="map-card"
        className="mx-3 mb-1 flex min-h-0 flex-1 flex-col rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-[#181715]"
      >
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-[#8a847b]">
          <span>云图与雷达</span>
          <span>时间均为北京时间</span>
        </div>
        <OverlayPills />
        <BasemapPills />
        <LayerCaption />
        <div className="relative mt-2 min-h-[168px] flex-1 overflow-hidden rounded-xl">
          <MapCanvas onMap={onMap} active={active} marker={marker} />
          <ZoomButtons />
          <MapCredit />
          {inspect && <InspectCard place={inspect} onClose={onCloseInspect} />}
        </div>
        <div className="mt-2 flex flex-col gap-2">
          <TimelineBar />
          <OpacityBar />
          <LegendBar />
        </div>
      </section>
    </div>
  )
}

function InspectCard({ place, onClose }: { place: Place; onClose: () => void }) {
  const rememberPlace = useAppStore((state) => state.rememberPlace)
  return (
    <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-[800] flex items-center gap-2 rounded-xl border border-white/10 bg-[#1c1b19]/95 px-2.5 py-2 text-[#f6f3ec]">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{place.name}</div>
        {place.admin && <div className="truncate text-[11px] text-[#b7b1a6]">{place.admin}</div>}
      </div>
      <button
        type="button"
        disabled={place.name === '正在识别这个点'}
        className="h-9 shrink-0 rounded-full bg-[#8CD8C1] px-3 text-[13px] font-medium text-[#0F1714] disabled:opacity-50"
        onClick={() => {
          rememberPlace(place)
          useAppStore.getState().setMapOpen(false)
        }}
      >
        查看预报
      </button>
      <button type="button" aria-label="关闭" className="h-9 w-9 shrink-0 rounded-full text-lg text-[#d9d4cb]" onClick={onClose}>
        ×
      </button>
    </div>
  )
}

const OVERLAYS: Array<{ id: 'radar' | SatelliteId; label: string; testId: string }> = [
  { id: 'radar', label: '降水雷达', testId: 'overlay-radar' },
  { id: 'cloud', label: '云团', testId: 'overlay-cloud' },
  { id: 'ir', label: '葵花红外', testId: 'overlay-ir' },
  { id: 'vis', label: '葵花可见光', testId: 'overlay-vis' },
  { id: 'truecolor', label: '极轨真彩', testId: 'overlay-truecolor' },
]

function pillClass(on: boolean) {
  return cn(
    'inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] leading-none max-[420px]:px-2 max-[420px]:text-[12px]',
    on
      ? 'bg-[#8CD8C1] font-medium text-[#0F1714]'
      : 'border border-black/10 bg-[#f6f4f0] text-[#3f3a34] dark:border-white/15 dark:bg-[#141311] dark:text-[#e7e3da]',
  )
}

function OverlayPills() {
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const owmLayer = useAppStore((state) => state.owmLayer)
  const owmKey = useAppStore((state) => state.apiKeys.owm)
  const choose = (id: 'radar' | SatelliteId | 'owm-precip' | 'owm-clouds') => {
    const state = useAppStore.getState()
    if (id === 'radar') {
      if (state.radarOn) {
        state.setRadarOn(false)
        return
      }
      state.setSatellite(null)
      state.setOwmLayer('none')
      state.setRadarOn(true)
      return
    }
    if (id === 'owm-precip' || id === 'owm-clouds') {
      const next = id === 'owm-precip' ? 'precipitation' : 'clouds'
      if (state.owmLayer === next) {
        state.setOwmLayer('none')
        return
      }
      state.setRadarOn(false)
      state.setSatellite(null)
      state.setOwmLayer(next)
      return
    }
    if (state.satellite === id) {
      state.setSatellite(null)
      return
    }
    state.setRadarOn(false)
    state.setOwmLayer('none')
    state.setSatellite(id)
  }
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {OVERLAYS.map((item) => {
        const on = item.id === 'radar' ? radarOn : satellite === item.id
        return (
          <button key={item.id} type="button" data-testid={item.testId} data-on={on ? 'true' : 'false'} className={pillClass(on)} onClick={() => choose(item.id)}>
            {item.label}
          </button>
        )
      })}
      {owmKey && (
        <>
          <button type="button" data-on={owmLayer === 'precipitation' ? 'true' : 'false'} className={pillClass(owmLayer === 'precipitation')} onClick={() => choose('owm-precip')}>
            OWM 降水
          </button>
          <button type="button" data-on={owmLayer === 'clouds' ? 'true' : 'false'} className={pillClass(owmLayer === 'clouds')} onClick={() => choose('owm-clouds')}>
            OWM 云
          </button>
        </>
      )}
    </div>
  )
}

function BasemapPills() {
  const basemap = useAppStore((state) => state.basemap)
  const setBasemap = useAppStore((state) => state.setBasemap)
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {BASEMAP_CHOICES.map((choice) => (
        <button
          key={choice.id}
          type="button"
          data-testid={`basemap-${choice.id}`}
          data-on={basemap === choice.id ? 'true' : 'false'}
          className={pillClass(basemap === choice.id)}
          onClick={() => setBasemap(choice.id)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  )
}

function LayerCaption() {
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const owmLayer = useAppStore((state) => state.owmLayer)
  const basemap = useAppStore((state) => state.basemap)
  const radar = useRadarFrames(radarOn)
  const sat = useSatelliteFrames(satellite)
  const pushToast = useAppStore((state) => state.pushToast)
  const told = useRef('')
  useEffect(() => {
    if (!radarOn || !radar.isError || radar.data) return
    const token = String(radar.errorUpdatedAt)
    if (told.current === token) return
    told.current = token
    pushToast('降水雷达暂时没有连上，可以点重试')
  }, [radarOn, radar.isError, radar.data, radar.errorUpdatedAt, pushToast])
  let text = '点一层云图或雷达。播放条上的时间都是北京时间。'
  if (radarOn && radar.isError && !radar.data) {
    text = '降水雷达暂时没有连上。'
  } else if (radarOn && radar.isLoading && !radar.data) {
    text = '正在取过去两小时的降水雷达。'
  } else if (satellite && sat.isSuccess && (sat.data?.length ?? 0) === 0) {
    text = '这一层云图暂时没有可用的画面。'
  } else if (radarOn) {
    text = '过去约 2 小时的降水雷达。中国内陆公开雷达可能稀疏。缩放超过 7 级只放大，不再请求更细的雷达瓦片。'
  } else if (satellite === 'cloud') {
    text = '葵花红外增强后的云团，约 30 分钟一张，播放可看过去数小时的移动。圆晕和箭头来自云量与风。缩放超过 6 级只放大。'
  } else if (satellite === 'ir') {
    text = '葵花 8/9 红外，约 10 分钟一张，昼夜都能看。缩放超过 6 级只放大，不再请求更细的云图瓦片。'
  } else if (satellite === 'vis') {
    text = '葵花可见光，约 10 分钟一张。夜间自动改用北京时间 08:00–16:00 的白天画面。缩放超过 7 级只放大。'
  } else if (satellite === 'truecolor') {
    text = '极轨卫星 NOAA-20 真彩色，按日合成。缩放超过 9 级只放大。'
  } else if (satellite === 'airmass') {
    text = '葵花气团，约 10 分钟一张。缩放超过 6 级只放大，不再请求更细的云图瓦片。'
  } else if (owmLayer === 'precipitation') {
    text = 'OpenWeatherMap 降水图层。需要自己的密钥，失败时不会挡住底图。'
  } else if (owmLayer === 'clouds') {
    text = 'OpenWeatherMap 云图层。需要自己的密钥。'
  }
  if (basemap === 'amap') {
    text += ' 高德底图是 GCJ-02，和云图、雷达的 WGS84 会有几百米偏移。'
  }
  const radarDown = radarOn && radar.isError && !radar.data
  return (
    <p className="mt-2 text-[12px] leading-5 text-[#8a847b]">
      {text}
      {radarDown && (
        <button type="button" data-testid="radar-retry" className="ml-2 underline" onClick={() => void radar.refetch()}>
          重试
        </button>
      )}
    </p>
  )
}

function ZoomButtons() {
  const map = useContext(MapHandleContext)
  return (
    <div className="absolute right-2 top-2 z-[800] overflow-hidden rounded-lg border border-white/10 bg-[#1c1b19] text-[#f4f1ea] shadow-md">
      <button type="button" aria-label="放大" className="flex h-10 w-10 items-center justify-center text-lg leading-none" onClick={() => map?.zoomIn()}>
        +
      </button>
      <div className="mx-2 h-px bg-white/15" />
      <button type="button" aria-label="缩小" className="flex h-10 w-10 items-center justify-center text-lg leading-none" onClick={() => map?.zoomOut()}>
        −
      </button>
    </div>
  )
}

function MapCredit() {
  const basemap = useAppStore((state) => state.basemap)
  const theme = useResolvedTheme()
  const credit = basemapFor(basemap, theme).attribution
  return (
    <div className="pointer-events-none absolute left-2 top-2 z-[800] max-w-[9rem] rounded-md bg-[#1c1b19]/92 px-1.5 py-1 text-[10px] leading-tight text-[#d9d4cb]">
      Leaflet
      <br />
      Tiles {credit}
    </div>
  )
}

function barClass() {
  return 'flex min-h-11 items-center gap-2 rounded-xl border border-black/10 bg-[#f7f5f2] px-2 dark:border-white/10 dark:bg-[#141311]'
}

function TimelineBar() {
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const pushToast = useAppStore((state) => state.pushToast)
  const radar = useRadarFrames(radarOn)
  const sat = useSatelliteFrames(satellite)
  const playback = usePlayback()
  const frames = overlayFrames({
    radarOn,
    radar: radar.data ?? [],
    satellite: satellite ? SATELLITE[satellite] : null,
    times: sat.data ?? [],
  })
  const activeLength = frames.length
  const index = radarOn ? playback.radarIndex : playback.satIndex
  const { playing, setPlaying, setRadarIndex, setSatIndex, saveData } = playback

  useEffect(() => {
    if (!playing) return
    if (saveData || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false)
      return
    }
    const onHide = () => {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [playing, saveData, setPlaying])

  const frameKey = frames.map((frame) => frame.key).join('|')
  useEffect(() => {
    if (!frames.length) return
    if (radarOn) setRadarIndex(frames.length - 1)
    else if (satellite) setSatIndex(frames.length - 1)
  }, [radarOn, satellite, frameKey, frames.length, setRadarIndex, setSatIndex])

  const current = frames[Math.min(index, Math.max(0, frames.length - 1))]
  const label = timelineLabel(radarOn, satellite, radarOn && current ? Number(current.key) : undefined, !radarOn ? current?.key : undefined)
  const disabled = activeLength < 2
  return (
    <div className={barClass()}>
      <button
        type="button"
        className="h-8 shrink-0 rounded-full bg-[#1c1b19] px-3 text-[13px] text-[#f4f1ea] disabled:opacity-40"
        disabled={disabled && !playing}
        onClick={() => {
          if (saveData) {
            pushToast('省流模式下先不自动播放，可以拖动时间')
            return
          }
          if (disabled) return
          if (!playing && index >= activeLength - 1) {
            if (radarOn) setRadarIndex(0)
            else setSatIndex(0)
          }
          setPlaying(!playing)
        }}
      >
        {playing ? '暂停' : '播放'}
      </button>
      <input
        className="map-range min-w-0 flex-1"
        type="range"
        min={0}
        max={Math.max(0, activeLength - 1)}
        step={1}
        disabled={activeLength === 0}
        aria-label="时间"
        value={activeLength ? Math.min(index, activeLength - 1) : 0}
        style={{ '--fill': fillPercent(activeLength ? Math.min(index, activeLength - 1) : 0, 0, Math.max(0, activeLength - 1)) } as CSSProperties}
        onChange={(event) => {
          setPlaying(false)
          const next = Number(event.target.value)
          if (radarOn) setRadarIndex(next)
          else setSatIndex(next)
        }}
      />
      <span className="tnum w-[9.6rem] shrink-0 text-right text-[11px] leading-tight text-[#8a847b]">{label}</span>
    </div>
  )
}

function OpacityBar() {
  const radarOn = useAppStore((state) => state.radarOn)
  const radarOpacity = useAppStore((state) => state.radarOpacity)
  const satelliteOpacity = useAppStore((state) => state.satelliteOpacity)
  const setRadarOpacity = useAppStore((state) => state.setRadarOpacity)
  const setSatelliteOpacity = useAppStore((state) => state.setSatelliteOpacity)
  const value = radarOn ? radarOpacity : satelliteOpacity
  const setValue = radarOn ? setRadarOpacity : setSatelliteOpacity
  return (
    <div className={barClass()}>
      <span className="shrink-0 pl-1 text-[13px] text-[#8a847b]">透明度</span>
      <input
        className="map-range min-w-0 flex-1"
        type="range"
        min={0.2}
        max={1}
        step={0.01}
        aria-label="透明度"
        value={value}
        style={{ '--fill': fillPercent(value, 0.2, 1) } as CSSProperties}
        onChange={(event) => setValue(Number(event.target.value))}
      />
      <ViewpointButtons />
    </div>
  )
}

function ViewpointButtons() {
  const map = useContext(MapHandleContext)
  const place = useAppStore((state) => state.place)
  const go = (latitude: number, longitude: number, zoom: number) => {
    if (!map) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.flyTo([latitude, longitude], zoom, { duration: reduce ? 0 : 0.9 })
  }
  return (
    <div className="flex shrink-0 gap-1.5">
      <button type="button" data-testid="view-city" className={pillClass(false) + ' !h-8 !px-3'} onClick={() => go(place.latitude, place.longitude, 11)}>
        城市
      </button>
      <button type="button" data-testid="view-east-asia" className={pillClass(false) + ' !h-8 !px-3'} onClick={() => go(35, 108, 4)}>
        东亚
      </button>
    </div>
  )
}

function LegendBar() {
  const radarOn = useAppStore((state) => state.radarOn)
  const satellite = useAppStore((state) => state.satellite)
  const owmLayer = useAppStore((state) => state.owmLayer)
  const rain = radarOn || owmLayer === 'precipitation'
  const cloud = !rain && satellite === 'cloud'
  const infrared = !rain && !cloud && satellite === 'ir'
  if (cloud) {
    return (
      <div className={barClass() + ' flex-col items-stretch justify-center gap-1 py-1.5'}>
        <div className="flex justify-between px-1 text-[11px] text-[#8a847b]">
          <span>晴空</span>
          <span>薄云</span>
          <span>厚云</span>
          <span>强对流云团</span>
        </div>
        <div className="mx-1 h-2 rounded-full" style={{ background: 'linear-gradient(90deg, #94a3b8, #e2e8f0, #64748b, #7c3aed)' }} />
      </div>
    )
  }
  if (!rain && !infrared) return null
  return (
    <div className={barClass()}>
      <span className="shrink-0 pl-1 text-[13px] text-[#8a847b]">{rain ? '弱' : '暖'}</span>
      <div
        className="h-2 min-w-0 flex-1 rounded-full"
        style={{
          background: rain
            ? 'linear-gradient(90deg, #3b82f6, #22c55e, #eab308, #f97316, #ef4444)'
            : 'linear-gradient(90deg, #7f1d1d, #64748b, #e2e8f0)',
        }}
      />
      <span className="shrink-0 pr-1 text-[13px] text-[#8a847b]">{rain ? '强' : '冷'}</span>
    </div>
  )
}

function fillPercent(value: number, min: number, max: number): string {
  if (max <= min) return '0%'
  return `${Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))}%`
}

function beijingClock(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Shanghai',
  }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`
}

function timelineLabel(radarOn: boolean, satellite: SatelliteId | null, radarEpoch: number | undefined, satStamp: string | undefined): string {
  if (radarOn && radarEpoch) return `${beijingClock(new Date(radarEpoch * 1000))} 北京时间 · 实况`
  if (satellite && satStamp && satStamp !== 'default') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(satStamp)) return `${satStamp.slice(5).replace('-', '/')} 北京时间 · 日合成`
    const instant = new Date(satStamp)
    if (!Number.isNaN(instant.getTime())) return `${beijingClock(instant)} 北京时间 · ${satellite === 'cloud' ? '云团' : '云图'}`
  }
  return `${beijingClock(new Date())} 北京时间`
}

