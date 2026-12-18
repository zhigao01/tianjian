import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { analyzeLocal, analyzeNational, briefingFacts, type WeatherBriefing } from '@/core/aiWeatherAnalysis'
import { llmConfigured, requestDeepAnalysis } from '@/core/llmAnalysis'
import { buildCompareRows } from '@/core/modelEnsemble'
import { nearestRegion } from '@/layers/cloudClusters'
import { TianjianMark } from '@/components/brand/TianjianMark'
import { useAirQuality, useCloudGrid, useForecast, useMetSeries, useModelWeek, useRegionalOutlook } from '@/hooks/useForecast'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'

const CONFIDENCE_TONE = {
  高: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  中: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
  低: 'bg-slate-500/15 text-muted',
}

export function AiAnalysisCard({ scope }: { scope: 'local' | 'national' }) {
  const place = useAppStore((state) => state.place)
  const local = useLocalBriefing(scope === 'local')
  const national = useNationalBriefing(scope === 'national')
  const briefing = scope === 'local' ? local : national
  if (!briefing) return null
  const resetKey = scope === 'local' ? `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}` : 'national'
  return <BriefingCard key={resetKey} briefing={briefing} />
}

function useLocalBriefing(enabled: boolean): WeatherBriefing | null {
  const place = useAppStore((state) => state.place)
  const forecast = useForecast()
  const models = useModelWeek()
  const met = useMetSeries()
  const air = useAirQuality()
  const outlook = useRegionalOutlook()
  const bundle = forecast.data
  return useMemo(() => {
    if (!enabled || !bundle) return null
    const regionId = nearestRegion(place.latitude, place.longitude)
    const region = outlook.data?.regions.find((item) => item.regionId === regionId)
    return analyzeLocal({
      placeName: place.name,
      timeZone: bundle.timezone,
      now: new Date(),
      current: {
        temperature: bundle.current.temperature,
        apparentTemperature: bundle.current.apparentTemperature,
        windSpeed: bundle.current.windSpeed,
        humidity: bundle.current.humidity,
        cloudCover: bundle.current.cloudCover,
        precipitation: bundle.current.precipitation,
        weatherText: bundle.current.weatherText,
        visibility: bundle.current.visibility,
        aqi: air.data?.usAqi ?? null,
      },
      hours: bundle.hourly,
      ensemble: buildCompareRows(models.data?.hours ?? [], 'temperature', met.data ?? null),
      regionSummary: region?.summary ?? null,
    })
  }, [enabled, bundle, place.name, place.latitude, place.longitude, models.data, met.data, air.data, outlook.data])
}

function useNationalBriefing(enabled: boolean): WeatherBriefing | null {
  const outlook = useRegionalOutlook()
  const grid = useCloudGrid(enabled)
  return useMemo(() => {
    if (!enabled || !outlook.data) return null
    const byId = new Map((grid.data ?? []).map((site) => [site.id, site]))
    const cities = outlook.data.cities ?? []
    return analyzeNational({
      now: new Date(),
      regionLines: outlook.data.regions.map((region) => ({ regionId: region.regionId, summary: region.summary })),
      cities: cities.map((city) => {
        const live = byId.get(city.id)
        return {
          name: city.name,
          regionId: city.regionId,
          daily: city.daily,
          temperature: live?.current.temperature ?? null,
          humidity: live?.current.humidity ?? null,
          pressure: live?.current.pressure ?? null,
          cloud: live?.current.cloud ?? null,
          windSpeed: live?.current.windSpeed ?? null,
        }
      }),
    })
  }, [enabled, outlook.data, grid.data])
}

function BriefingCard({ briefing }: { briefing: WeatherBriefing }) {
  const [open, setOpen] = useState(false)
  const [deep, setDeep] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const llm = useAppStore((state) => state.llm)
  const pushToast = useAppStore((state) => state.pushToast)
  const queryClient = useQueryClient()
  const configured = llmConfigured(llm)
  const deepAbort = useRef<AbortController | null>(null)
  useEffect(() => () => deepAbort.current?.abort(), [])
  const refresh = () => {
    setDeep(null)
    void queryClient.invalidateQueries({ queryKey: ['forecast'] })
    void queryClient.invalidateQueries({ queryKey: ['models'] })
    void queryClient.invalidateQueries({ queryKey: ['met-series'] })
    void queryClient.invalidateQueries({ queryKey: ['regional-outlook'] })
    void queryClient.invalidateQueries({ queryKey: ['cloud-grid'] })
    void queryClient.invalidateQueries({ queryKey: ['aqi'] })
  }
  const deepen = async () => {
    if (!configured || pending) return
    deepAbort.current?.abort()
    const controller = new AbortController()
    deepAbort.current = controller
    setPending(true)
    try {
      const text = await requestDeepAnalysis(
        llm,
        '你是天鉴的气象分析。用简体中文，依据给定的多源事实写一段更深的推演。不要编造事实里没有的数字。分短段，不要用标题符号堆砌。',
        briefingFacts(briefing),
        controller.signal,
      )
      setDeep(text)
      setOpen(true)
    } catch {
      if (controller.signal.aborted) return
      pushToast('深度分析没有连上，先看内置结论')
    } finally {
      setPending(false)
    }
  }
  return (
    <section data-testid="ai-analysis" data-scope={briefing.scope} className="rounded-3xl border border-slate-500/10 bg-slate-500/[0.05] px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TianjianMark className="h-5 w-5" />
          <span className="rounded-full bg-[#8CD8C1] px-2 py-0.5 text-[11px] font-medium text-[#0F1714]">AI 分析</span>
          <span className={cn('rounded-full px-2 py-0.5 text-[11px]', CONFIDENCE_TONE[briefing.confidence])}>把握{briefing.confidence}</span>
        </div>
        <button type="button" className="h-8 rounded-full px-2 text-[12px] text-muted" onClick={refresh}>
          重新分析
        </button>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{briefing.headline}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {briefing.tags.map((tag) => (
          <span key={tag} className="rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] text-muted">
            {tag}
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="h-9 rounded-full bg-slate-500/10 px-3 text-[13px]" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? '收起' : '展开'}
        </button>
        {configured && (
          <button type="button" className="h-9 rounded-full bg-[#8CD8C1] px-3 text-[13px] font-medium text-[#0F1714] disabled:opacity-60" disabled={pending} onClick={() => void deepen()}>
            {pending ? '推演中' : 'AI 深度推演'}
          </button>
        )}
      </div>
      {!configured && <p className="mt-2 text-[11px] leading-relaxed text-muted">未配置深度接口，当前是内置多源分析。可以在设置里填 OpenAI 兼容接口。</p>}
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {briefing.blocks.map((block) => (
            <div key={block.title}>
              <h4 className="text-[13px] font-medium">{block.title}</h4>
              <p className="mt-1 text-sm leading-relaxed text-muted">{block.body}</p>
            </div>
          ))}
          {deep && (
            <div>
              <h4 className="text-[13px] font-medium">深度推演</h4>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{deep}</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
