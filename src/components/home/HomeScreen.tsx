import { useEffect, useRef } from 'react'
import { ForecastPanel } from '@/components/weather/ForecastPanel'
import { RegionalOutlook } from '@/components/weather/RegionalOutlook'
import { SourceMenu, ThemeButton, UnitButton } from '@/components/chrome/Chrome'
import { TianjianMark } from '@/components/brand/TianjianMark'
import { UiIcon } from '@/components/icons/WeatherIcon'
import { cn } from '@/lib/cn'
import { useAppStore, type PanelTab } from '@/store/useAppStore'

let launchStarted = false

function useAutoLocate() {
  useEffect(() => {
    const start = () => {
      if (launchStarted || useAppStore.getState().manualPin) return
      launchStarted = true
      void useAppStore.getState().relocate(false)
    }
    if (useAppStore.persist.hasHydrated()) start()
    return useAppStore.persist.onFinishHydration(start)
  }, [])
}

export function HomeScreen() {
  useAutoLocate()
  const place = useAppStore((state) => state.place)
  const locating = useAppStore((state) => state.locating)
  const tab = useAppStore((state) => state.panelTab)
  const setTab = useAppStore((state) => state.setPanelTab)
  const mapOpen = useAppStore((state) => state.mapOpen)
  const subtitle = place.admin && place.admin !== place.name ? place.admin : place.country && place.country !== '中国' ? place.country : ''

  return (
    <div className="h-[100dvh] overflow-y-auto overflow-x-hidden bg-[rgb(var(--page))]" data-testid="forecast-home">
      <header className="page-bar sticky top-0 z-30 border-b border-slate-500/10" style={{ paddingTop: 'max(12px, var(--sat))' }}>
        <div className="mx-auto flex w-full max-w-3xl items-start gap-2 px-4 pb-2 pt-2">
          <div className="min-w-0 flex-1">
            <div data-testid="app-brand" className="mb-1 flex items-center gap-1.5 text-[13px] font-medium tracking-wide">
              <TianjianMark className="h-5 w-5" />
              天鉴
            </div>
            <h1 data-testid="place-title" className="truncate text-[1.7rem] font-semibold leading-tight tracking-tight">
              {place.name}
            </h1>
            <p data-testid="place-subtitle" className="mt-0.5 min-h-5 truncate text-[13px] text-muted">
              {locating ? '正在定位到县、乡、村…' : subtitle}
            </p>
            <button
              type="button"
              className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-full bg-slate-500/10 px-3 text-[13px]"
              onClick={() => void useAppStore.getState().relocate(true)}
            >
              <span className={locating ? 'animate-pulse' : ''}>
                <UiIcon name="locate" />
              </span>
              {locating ? '定位中' : '重新定位'}
            </button>
          </div>
          <button type="button" aria-label="搜索" className="icon-btn" onClick={() => useAppStore.getState().setSearchOpen(true)}>
            <UiIcon name="search" />
          </button>
          <button
            type="button"
            aria-label="云图 / 地图"
            data-testid="open-map"
            className="h-11 shrink-0 rounded-full bg-sky-500 px-3.5 text-sm font-medium text-white"
            onClick={() => useAppStore.getState().setMapOpen(true)}
          >
            云图 / 地图
          </button>
        </div>
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 px-4 pb-3">
          <div className="flex h-11 min-w-[12.5rem] flex-1 rounded-full bg-slate-500/10 p-1 sm:max-w-xs sm:flex-none" role="tablist" aria-label="预报范围">
            <Tab id="forecast" current={tab} label="本地预报" onClick={setTab} />
            <Tab id="outlook" current={tab} label="全国形势" onClick={setTab} />
          </div>
          <div className="ml-auto flex items-center">
            <UnitButton />
            <ThemeButton />
            <SourceMenu />
            <button type="button" aria-label="设置" className="icon-btn" onClick={() => useAppStore.getState().setSettingsOpen(true)}>
              <UiIcon name="settings" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl pb-[max(2.5rem,var(--sab))] pl-4 pr-10 pt-6 sm:px-6">
        {tab === 'forecast' ? <ForecastPanel /> : <RegionalOutlook />}
      </main>
      {!mapOpen && <EdgeCatcher />}
      {!mapOpen && (
        <button
          type="button"
          aria-label="打开地图"
          className="fixed right-0 top-1/2 z-20 flex h-20 w-8 -translate-y-1/2 items-center justify-center rounded-l-2xl bg-slate-900/10 text-[12px] text-muted [writing-mode:vertical-rl] dark:bg-white/10"
          onClick={() => useAppStore.getState().setMapOpen(true)}
        >
          地图
        </button>
      )}
    </div>
  )
}

function Tab({ id, current, label, onClick }: { id: PanelTab; current: PanelTab; label: string; onClick: (tab: PanelTab) => void }) {
  const selected = current === id
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={cn('h-full flex-1 rounded-full px-3 text-sm', selected ? 'bg-[rgb(var(--glass))] shadow-sm' : 'text-muted')}
      onClick={() => onClick(id)}
    >
      {label}
    </button>
  )
}

function EdgeCatcher() {
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  return (
    <div
      aria-hidden
      className="fixed inset-y-0 right-0 z-20 w-3 touch-pan-y"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
      }}
      onPointerMove={(event) => {
        const origin = start.current
        if (!origin || origin.id !== event.pointerId) return
        const dx = event.clientX - origin.x
        const dy = event.clientY - origin.y
        if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
          start.current = null
          return
        }
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          start.current = null
          useAppStore.getState().setMapOpen(true)
        }
      }}
      onPointerUp={() => {
        start.current = null
      }}
      onPointerCancel={() => {
        start.current = null
      }}
    />
  )
}
