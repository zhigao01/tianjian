import { CircleMarker, Marker } from 'react-leaflet'
import L from 'leaflet'
import { buildCloudMarkers } from '@/layers/cloudClusters'
import { useCloudGrid } from '@/hooks/useForecast'
import { useAppStore } from '@/store/useAppStore'

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
}

function badgeIcon(label: string) {
  return L.divIcon({
    className: 'cloud-badge',
    html: `<span>${escapeHtml(label)}</span>`,
    iconSize: [76, 20],
    iconAnchor: [38, 58],
  })
}

function arrowIcon(bearing: number) {
  return L.divIcon({
    className: 'cloud-arrow',
    html: `<span style="transform:rotate(${bearing.toFixed(0)}deg)">↑</span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

export function CloudField({ stamp, opacity }: { stamp: string | null; opacity: number }) {
  const place = useAppStore((state) => state.place)
  const grid = useCloudGrid(true)
  const markers = buildCloudMarkers(grid.data ?? [], stamp, Date.now(), place)
  const alpha = Math.min(1, Math.max(0.25, opacity))
  return (
    <>
      {markers.map((marker) => (
        <CircleMarker
          key={`${marker.id}-halo`}
          center={[marker.latitude, marker.longitude]}
          radius={marker.radius}
          interactive={false}
          pathOptions={{ color: marker.stroke, weight: 1.25, fillColor: marker.fill, fillOpacity: 0.32 * alpha, opacity: 0.85 * alpha }}
        />
      ))}
      {markers.map((marker) =>
        marker.showArrow ? (
          <Marker key={`${marker.id}-arrow`} position={[marker.latitude, marker.longitude]} icon={arrowIcon(marker.driftBearing)} interactive={false} />
        ) : null,
      )}
      {markers.map((marker) =>
        marker.label ? (
          <Marker key={`${marker.id}-badge`} position={[marker.latitude, marker.longitude]} icon={badgeIcon(marker.label)} interactive={false} />
        ) : null,
      )}
    </>
  )
}
