export type SatelliteId = 'ir' | 'vis' | 'airmass' | 'truecolor' | 'cloud'

export interface SatelliteLayer {
  id: SatelliteId
  label: string
  detail: string
  layer: string
  tileMatrixSet: string
  maxNativeZoom: number
  ext: 'png' | 'jpg'
  /** daily products use YYYY-MM-DD; himawari uses 10-minute UTC stamps */
  cadence: '10min' | 'day'
}

/**
 * NASA GIBS EPSG:3857. Tile order is {z}/{y}/{x}, not XYZ.
 * Visible imagery must use Level7 — Level6 returns HTTP 400.
 * Do not download the Capabilities XML on the client.
 */
export const SATELLITE: Record<SatelliteId, SatelliteLayer> = {
  ir: {
    id: 'ir',
    label: '红外云图',
    detail: '葵花 8/9 红外 · 昼夜',
    layer: 'Himawari_AHI_Band13_Clean_Infrared',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxNativeZoom: 6,
    ext: 'png',
    cadence: '10min',
  },
  vis: {
    id: 'vis',
    label: '可见光',
    detail: '葵花可见光 · 夜间改看白天',
    layer: 'Himawari_AHI_Band3_Red_Visible_1km',
    tileMatrixSet: 'GoogleMapsCompatible_Level7',
    maxNativeZoom: 7,
    ext: 'png',
    cadence: '10min',
  },
  airmass: {
    id: 'airmass',
    label: '气团',
    detail: '葵花气团',
    layer: 'Himawari_AHI_Air_Mass',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxNativeZoom: 6,
    ext: 'png',
    cadence: '10min',
  },
  truecolor: {
    id: 'truecolor',
    label: '真彩色',
    detail: 'VIIRS NOAA-20 日合成',
    layer: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor',
    tileMatrixSet: 'GoogleMapsCompatible_Level9',
    maxNativeZoom: 9,
    ext: 'jpg',
    cadence: 'day',
  },
  cloud: {
    id: 'cloud',
    label: '云团',
    detail: '葵花红外增强 · 过去数小时',
    layer: 'Himawari_AHI_Band13_Clean_Infrared',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxNativeZoom: 6,
    ext: 'png',
    cadence: '10min',
  },
}

export const RAIN_MAX_NATIVE_ZOOM = 7
/** Map zoom ceiling. Overlay layers must use this too, or zoom 13+ deletes their tiles. */
export const MAP_ZOOM_MAX = 18
/** Radar keeps the current frame, the previous one, and this many frames ahead. */
export const RADAR_LOOKAHEAD = 2
export const RADAR_KEEP_BUFFER = 2
/** RainViewer path hashes leave the catalog after about two hours. */
export const RADAR_FRAME_MAX_AGE_MS = 3 * 60 * 60 * 1000
export const RADAR_FRAME_FUTURE_SLACK_MS = 15 * 60 * 1000

export const TRANSPARENT_TILE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

export function gibsTileTemplate(layer: SatelliteLayer, time: string): string {
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer.layer}/default/${time}/${layer.tileMatrixSet}/{z}/{y}/{x}.${layer.ext}`
}

export function gibsTileUrl(layer: SatelliteLayer, time: string, z: number, x: number, y: number): string {
  return gibsTileTemplate(layer, time)
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y))
}

function satelliteCursor(now: Date, lagMinutes: number, stepMinutes: number): Date {
  const cursor = new Date(now.getTime() - lagMinutes * 60_000)
  cursor.setUTCSeconds(0, 0)
  const minutes = cursor.getUTCMinutes()
  cursor.setUTCMinutes(minutes - (minutes % stepMinutes))
  return cursor
}

export function recentSatelliteTimes(now: Date, count = 8, lagMinutes = 80, stepMinutes = 10): string[] {
  const cursor = satelliteCursor(now, lagMinutes, stepMinutes)
  const stamps: string[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    const instant = new Date(cursor.getTime() - index * stepMinutes * 60_000)
    stamps.push(instant.toISOString().replace(/\.\d{3}Z$/, 'Z'))
  }
  return stamps
}

/** Beijing clock minutes, using Asia/Shanghai so the result does not follow the device zone. */
export function beijingClockMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)
  let hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0')
  if (hour === 24) hour = 0
  return hour * 60 + minute
}

/** Himawari visible band is black at night. Daytime is Beijing 08:00 through 16:00 inclusive. */
export function isBeijingVisibleDay(instant: Date): boolean {
  const minutes = beijingClockMinutes(instant)
  return minutes >= 8 * 60 && minutes <= 16 * 60
}

/**
 * Newest `count` Himawari stamps whose Beijing time falls in 08:00–16:00.
 * At night this walks back to the previous afternoon instead of returning a black frame.
 */
export function daytimeVisibleTimes(now: Date, count = 8, lagMinutes = 80, stepMinutes = 10): string[] {
  const cursor = satelliteCursor(now, lagMinutes, stepMinutes)
  const found: string[] = []
  const limit = Math.ceil((40 * 60) / stepMinutes)
  for (let step = 0; step < limit && found.length < count; step += 1) {
    const instant = new Date(cursor.getTime() - step * stepMinutes * 60_000)
    if (!isBeijingVisibleDay(instant)) continue
    found.push(instant.toISOString().replace(/\.\d{3}Z$/, 'Z'))
  }
  return found.reverse()
}

/** 30-minute Himawari infrared stamps covering the last several hours, for cloud drift. */
export function cloudClusterTimes(now: Date, count = 12, lagMinutes = 80, stepMinutes = 30): string[] {
  return recentSatelliteTimes(now, count, lagMinutes, stepMinutes)
}

/**
 * VIIRS daily composites are not processed for the current UTC date.
 * The newest stamp is yesterday, so playback never requests a blank "today".
 */
export function recentDailyDates(now: Date, count = 6): string[] {
  const dates: string[] = []
  for (let index = count; index >= 1; index -= 1) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    day.setUTCDate(day.getUTCDate() - index)
    dates.push(day.toISOString().slice(0, 10))
  }
  return dates
}

/**
 * RainViewer v2 tiles. Size stays 256 so it matches Leaflet's grid.
 * `{color}` 2 is the blue-to-red scale; `1_1` turns smoothing and snow on.
 * Zoom 8 and above is a normal HTTP 200 PNG that only says "Zoom Level Not Supported",
 * so callers must keep `maxNativeZoom` at 7 and scale instead of requesting a higher z.
 */
export function rainViewerTileTemplate(host: string, path: string): string {
  const root = host.replace(/\/$/, '')
  return `${root}${path}/256/{z}/{x}/{y}/2/1_1.png`
}

export interface RadarFrame {
  time: number
  url: string
}

/** Only `radar.past` is usable. `nowcast` and `satellite.infrared` are empty in 2026. */
export function rainFramesFromMaps(payload: {
  host?: string
  radar?: { past?: Array<{ time: number; path: string }> }
}): RadarFrame[] {
  const host = payload.host ?? 'https://tilecache.rainviewer.com'
  return (payload.radar?.past ?? []).map((frame) => ({
    time: frame.time,
    url: rainViewerTileTemplate(host, frame.path),
  }))
}

/** Drop hashes that have already rotated out, and anything dated in the future. */
export function freshRadarFrames(frames: RadarFrame[], nowMs: number): RadarFrame[] {
  return frames.filter((frame) => {
    const at = frame.time * 1000
    if (!Number.isFinite(at) || !frame.url) return false
    if (at > nowMs + RADAR_FRAME_FUTURE_SLACK_MS) return false
    return nowMs - at <= RADAR_FRAME_MAX_AGE_MS
  })
}

export type BasemapId = 'standard' | 'esri-dark' | 'esri-street' | 'esri-satellite' | 'amap'

export interface BasemapStyle {
  id: BasemapId
  /** Stacked HTTPS tile templates. Esri dark mode uses a base plus a label reference. */
  urls: string[]
  subdomains?: string
  attribution: string
  note?: string
}

const ESRI_STREET = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
const ESRI_DARK = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
const ESRI_DARK_LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
const ESRI_SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

/**
 * CARTO raster basemaps returned an "API KEY REQUIRED" watermark in Dec 2026,
 * so the default map is Esri. `standard` still follows the active theme.
 */
export function basemapFor(id: BasemapId | 'carto', theme: 'light' | 'dark'): BasemapStyle {
  const resolved: BasemapId = id === 'carto' ? 'standard' : id
  if (resolved === 'standard') {
    if (theme === 'dark') {
      return { id: 'standard', urls: [ESRI_DARK, ESRI_DARK_LABELS], attribution: '© Esri' }
    }
    return { id: 'standard', urls: [ESRI_STREET], attribution: '© Esri' }
  }
  if (resolved === 'esri-dark') {
    return { id: 'esri-dark', urls: [ESRI_DARK, ESRI_DARK_LABELS], attribution: '© Esri' }
  }
  if (resolved === 'esri-street') {
    return { id: 'esri-street', urls: [ESRI_STREET], attribution: '© Esri' }
  }
  if (resolved === 'esri-satellite') {
    return { id: 'esri-satellite', urls: [ESRI_SATELLITE], attribution: '© Esri, Maxar' }
  }
  return {
    id: 'amap',
    urls: ['https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}'],
    subdomains: '1234',
    attribution: '© 高德地图',
    note: '高德使用 GCJ-02，与天气瓦片的 WGS84 会有几百米偏移，看云图和雷达时可以忽略。',
  }
}

export function windyUrl(lat: number, lon: number, zoom: number): string {
  const z = Math.max(3, Math.min(12, Math.round(zoom)))
  return `https://www.windy.com/?${lat.toFixed(4)},${lon.toFixed(4)},${z}`
}

export function owmTileTemplate(layer: 'precipitation_new' | 'clouds_new', apiKey: string): string {
  return `https://tile.openweathermap.org/map/${layer}/{z}/{x}/{y}.png?appid=${encodeURIComponent(apiKey)}`
}

export const BASEMAP_CHOICES: Array<{ id: BasemapId; label: string }> = [
  { id: 'standard', label: '自动' },
  { id: 'esri-dark', label: '暗色' },
  { id: 'esri-street', label: '浅色' },
  { id: 'esri-satellite', label: '影像' },
  { id: 'amap', label: '高德' },
]
