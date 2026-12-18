import { AiAnalysisCard } from '@/components/weather/AiAnalysisCard'
import { useRegionalOutlook } from '@/hooks/useForecast'
import { useAppStore } from '@/store/useAppStore'
import type { PhenomenonTag } from '@/core/regionalAnalysis'

const TONE: Record<PhenomenonTag['tone'], string> = {
  cold: 'bg-sky-500/15 text-sky-700 dark:text-sky-200',
  snow: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-100',
  rain: 'bg-blue-500/15 text-blue-800 dark:text-blue-100',
  sun: 'bg-amber-500/15 text-amber-800 dark:text-amber-100',
  calm: 'bg-slate-500/10 text-muted',
}

export function RegionalOutlook() {
  const outlook = useRegionalOutlook()
  const focusMap = useAppStore((state) => state.focusMap)
  const data = outlook.data
  return (
    <div className="flex flex-col gap-4 pb-4">
      <div>
        <h3 className="text-[13px] font-medium tracking-wide text-muted">大区形势</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">用 16 个代表城市的 7 天多模式预报，归纳各大区趋势。这是形势，不是逐城精报。</p>
      </div>
      {data && <AiAnalysisCard scope="national" />}
      {outlook.isLoading && !data && <div className="h-24 animate-pulse rounded-2xl bg-slate-400/15" />}
      {data && (
        <section className="rounded-3xl bg-slate-500/10 px-4 py-3">
          <div className="text-[12px] text-muted">{data.headline}</div>
          <p className="mt-1 text-sm leading-relaxed">{data.summary}</p>
        </section>
      )}
      {data?.regions.map((region) => (
        <button
          key={region.regionId}
          type="button"
          onClick={() => focusMap(region.center.lat, region.center.lon, region.center.zoom)}
          className="rounded-3xl border border-slate-500/10 bg-slate-500/5 px-4 py-3 text-left transition active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-base">{region.name}</h4>
            {region.dateBadge && <span className="rounded-full bg-accent/15 px-2 py-1 text-[11px] text-accent">{region.dateBadge}</span>}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {region.tags.map((tag) => (
              <span key={tag.label} className={`rounded-full px-2 py-1 text-[11px] ${TONE[tag.tone]}`}>
                {tag.label}
              </span>
            ))}
            {region.tempPill && <span className="tnum rounded-full bg-slate-500/10 px-2 py-1 text-[11px]">{region.tempPill}</span>}
          </div>
          <p className="mt-2 text-sm leading-relaxed">{region.summary}</p>
          <p className="mt-2 text-[11px] text-muted">点一下，地图移到这一带</p>
        </button>
      ))}
      {outlook.isError && !data && <p className="text-sm text-muted">区域形势暂时没有取到。可以先看当前城市的预报。</p>}
    </div>
  )
}
