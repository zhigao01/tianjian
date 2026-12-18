import { ANCHORS, type RegionId } from '@/core/regionalAnalysis'
import type { CloudHour, CloudSite } from '@/providers/openMeteo'

export interface CloudGridPoint {
  id: string
  name: string
  regionId: RegionId | null
  latitude: number
  longitude: number
}

export type ClusterKind = 'thin' | 'high' | 'thick' | 'convective'

export interface CloudMarker {
  id: string
  name: string
  latitude: number
  longitude: number
  kind: ClusterKind
  label: string | null
  cloud: number
  radius: number
  fill: string
  stroke: string
  windSpeed: number
  driftBearing: number
  showArrow: boolean
}

const CONVECTIVE_CODES = new Set([80, 81, 82, 95, 96, 99])

const LOOK: Record<ClusterKind, { radius: number; fill: string; stroke: string; label: string | null }> = {
  thin: { radius: 18, fill: '#e2e8f0', stroke: '#8CD8C1', label: null },
  high: { radius: 28, fill: '#bae6fd', stroke: '#8CD8C1', label: '高云覆盖' },
  thick: { radius: 34, fill: '#94a3b8', stroke: '#f8fafc', label: '厚云带' },
  convective: { radius: 40, fill: '#7c3aed', stroke: '#ddd6fe', label: '对流云团' },
}

export function cloudGridPoints(place: { name: string; latitude: number; longitude: number }): CloudGridPoint[] {
  const points: CloudGridPoint[] = ANCHORS.map((city) => ({
    id: city.id,
    name: city.name,
    regionId: city.regionId,
    latitude: city.latitude,
    longitude: city.longitude,
  }))
  const near = points.some((point) => Math.hypot(point.latitude - place.latitude, point.longitude - place.longitude) < 0.4)
  if (!near) {
    points.push({
      id: 'here',
      name: place.name,
      regionId: nearestRegion(place.latitude, place.longitude),
      latitude: place.latitude,
      longitude: place.longitude,
    })
  }
  return points
}

export function nearestRegion(latitude: number, longitude: number): RegionId {
  let best = ANCHORS[0]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const city of ANCHORS) {
    const distance = Math.hypot(city.latitude - latitude, city.longitude - longitude)
    if (distance < bestDistance) {
      best = city
      bestDistance = distance
    }
  }
  return best.regionId
}

export function classifyCluster(sample: {
  cloud: number
  low: number
  high: number
  precip: number
  weatherCode: number
}): { kind: ClusterKind; label: string | null } | null {
  const convective =
    (CONVECTIVE_CODES.has(sample.weatherCode) && sample.cloud >= 40) ||
    (sample.precip >= 1.2 && sample.cloud >= 60 && sample.low >= 30)
  if (convective) return { kind: 'convective', label: LOOK.convective.label }
  if (sample.high >= 55 && sample.low < 35 && sample.cloud >= 45) return { kind: 'high', label: LOOK.high.label }
  if (sample.cloud >= 70) return { kind: 'thick', label: LOOK.thick.label }
  if (sample.cloud >= 40 || sample.precip >= 0.5) return { kind: 'thin', label: null }
  return null
}

export function driftBearing(windFrom: number): number {
  return (windFrom + 180) % 360
}

export function hourIndexForStamp(hours: Array<{ time: string }>, stamp: string | null, now = Date.now()): number {
  if (!hours.length) return 0
  const parsed = stamp && stamp !== 'default' ? new Date(stamp).getTime() : now
  const goal = Number.isFinite(parsed) ? parsed : now
  let best = 0
  let bestDelta = Number.POSITIVE_INFINITY
  hours.forEach((hour, index) => {
    const delta = Math.abs(new Date(hour.time).getTime() - goal)
    if (delta < bestDelta) {
      bestDelta = delta
      best = index
    }
  })
  return best
}

function markerFrom(site: CloudSite, hour: CloudHour): CloudMarker | null {
  const kind = classifyCluster(hour)
  if (!kind) return null
  const look = LOOK[kind.kind]
  return {
    id: site.id,
    name: site.name,
    latitude: site.latitude,
    longitude: site.longitude,
    kind: kind.kind,
    label: kind.label,
    cloud: hour.cloud,
    radius: look.radius,
    fill: look.fill,
    stroke: look.stroke,
    windSpeed: hour.windSpeed,
    driftBearing: driftBearing(hour.windDirection),
    showArrow: hour.windSpeed >= 8 && hour.cloud >= 45,
  }
}

/** Keep halos, but only the strongest masses get a text badge. */
export function limitBadges(markers: CloudMarker[], limit = 6): CloudMarker[] {
  const ranked = markers
    .filter((marker) => marker.label)
    .sort((a, b) => b.cloud - a.cloud || b.radius - a.radius)
    .slice(0, limit)
  const keep = new Set(ranked.map((marker) => marker.id))
  return markers.map((marker) => (marker.label && !keep.has(marker.id) ? { ...marker, label: null } : marker))
}

export function buildCloudMarkers(
  sites: CloudSite[],
  stamp: string | null,
  now = Date.now(),
  place?: { latitude: number; longitude: number },
): CloudMarker[] {
  const markers: CloudMarker[] = []
  for (const site of sites) {
    if (!site.hours.length) continue
    const hour = site.hours[hourIndexForStamp(site.hours, stamp, now)]
    const marker = markerFrom(site, hour)
    if (!marker) continue
    if (place && Math.hypot(site.latitude - place.latitude, site.longitude - place.longitude) < 0.15) marker.label = null
    markers.push(marker)
  }
  return limitBadges(markers)
}
