import { useRef, useState } from 'react'
import { MapExperience } from '@/components/map/MapExperience'
import { useAppStore } from '@/store/useAppStore'
import { cn } from '@/lib/cn'

export function MapDrawer() {
  const open = useAppStore((state) => state.mapOpen)
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)

  return (
    <>
      <button
        type="button"
        aria-label="关闭地图"
        className={cn('fixed inset-0 z-30 hidden bg-slate-950/40 lg:block', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={() => useAppStore.getState().setMapOpen(false)}
      />
      <aside
        data-testid="map-drawer"
        data-open={open ? 'true' : 'false'}
        className={cn(
          'fixed inset-y-0 right-0 z-40 w-full bg-[#f4f2ee] shadow-2xl transition-transform duration-300 ease-out dark:bg-[#141311] lg:w-[min(960px,86vw)]',
          open ? 'translate-x-0' : 'pointer-events-none translate-x-full',
        )}
        aria-hidden={!open}
      >
        {mounted && <MapExperience active={open} />}
        {open && <DrawerEdge onClose={() => useAppStore.getState().setMapOpen(false)} />}
      </aside>
    </>
  )
}

function DrawerEdge({ onClose }: { onClose: () => void }) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  return (
    <div
      aria-hidden
      className="absolute inset-y-0 left-0 z-20 w-4"
      style={{ touchAction: 'none' }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const origin = start.current
        if (!origin || origin.id !== event.pointerId) return
        const dx = event.clientX - origin.x
        const dy = event.clientY - origin.y
        if (dx > 64 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          start.current = null
          onClose()
        }
      }}
      onPointerUp={() => {
        start.current = null
      }}
    />
  )
}
