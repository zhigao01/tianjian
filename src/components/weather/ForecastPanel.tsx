import { useMemo, useState } from 'react'
import type { DayPoint, HourPoint, Units, WeatherBundle } from '@/types/weather'
import { aqiMeta } from '@/lib/aqi'
import { cn } from '@/lib/cn'
import { formatClock, formatPrecip, formatTemp, formatWeekday, formatWind, windDirection } from '@/lib/units'
import { COMPARE_MODELS } from '@/providers/models'
import { coolingSentence, countCoolingModels, dryDayCount, weekendCoolingLikely, type ModelWeekDay } from '@/core/modelWeek'
import { currentTakeaway, dailyTakeaway, hourlyHighlight } from '@/core/humanize'
import { useAirQuality, useForecast, useModelWeek } from '@/hooks/useForecast'
import { useAppStore } from '@/store/useAppStore'
import { WeatherIcon } from '@/components/icons/WeatherIcon'
import { AiAnalysisCard } from '@/components/weather/AiAnalysisCard'
import { HourlyCards } from '@/components/weather/HourlyCards'
import { ModelCompareChart } from '@/components/weather/ModelCompareChart'

function freshness(updatedAt: number, isError: boolean, timeZone: string): string {
  if (!updatedAt) return '正在获取'
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  const clock = formatClock(updatedAt, timeZone)
  if (offline || isError) return `离线 · 更新于 ${clock}`
  return `更新于 ${clock}`
}

function upcomingHours(hours: HourPoint[], now = Date.now()): HourPoint[] {
  const start = hours.findIndex((hour) => new Date(hour.time).getTime() >= now - 30 * 60 * 1000)
  const index = start < 0 ? 0 : start
  return hours.slice(index, index + 48)
}

export function ForecastPanel() {
  const units = useAppStore((state) => state.units)
  const providerId = useAppStore((state) => state.providerId)
  const model = useAppStore((state) => state.openMeteoModel)
  const forecast = useForecast()
  const models = useModelWeek()
  const air = useAirQuality()
  const bundle = forecast.data
  const hours = useMemo(() => (bundle ? upcomingHours(bundle.hourly) : []), [bundle])
  const modelHours = models.data?.hours ?? []
  const week = models.data?.week ?? []
  const cooling = useMemo(() => countCoolingModels(week), [week])
  const dry = bundle ? dryDayCount(bundle.daily.map((day) => ({ precipSum: day.precipitationSum, precipProbability: day.precipProbability, weatherCode: day.weatherCode }))) : 0
  const weekend = week.length ? weekendCoolingLikely(week, new Date(), bundle?.timezone ?? 'Asia/Shanghai') : false
  const takeaway = bundle
    ? currentTakeaway({
        hourly: hours.map((hour) => ({ time: hour.time, temperature: hour.temperature, precipProbability: hour.precipProbability })),
        now: new Date(),
        timeZone: bundle.timezone,
        dryDays: dry,
        coolingAgree: cooling.agree,
        coolingTotal: cooling.total,
        coolingDomestic: cooling.includesDomestic,
        coolingForeign: cooling.includesForeign,
        weekendCooling: weekend,
      })
    : ''

  return (
    <div className="flex flex-col gap-8 pb-4">
      <CurrentBlock
        bundle={bundle}
        units={units}
        takeaway={takeaway}
        loading={forecast.isLoading && !bundle}
        status={freshness(forecast.dataUpdatedAt, forecast.isError, bundle?.timezone ?? 'Asia/Shanghai')}
        source={bundle ? `${bundle.providerName}${bundle.modelName ? ` · ${bundle.modelName}` : ''}` : providerId === 'open-meteo' ? model : providerId}
      />
      {air.data && <AqiBlock usAqi={air.data.usAqi} pm25={air.data.pm25} pm10={air.data.pm10} />}
      {bundle && <AiAnalysisCard scope="local" />}
      {bundle && hours.length > 0 && (
        <section>
          <SectionTitle
            title="逐小时"
            extra={modelHours.length ? '气温与五模式温差' : hours.some((hour) => hour.precipProbability != null) ? '气温与降水概率' : '气温与降水量'}
          />
          <p className="mb-3 text-sm leading-relaxed text-muted">{hourlyHighlight(hours.map((hour) => ({ time: hour.time, temperature: hour.temperature, precipProbability: hour.precipProbability })), new Date(), bundle.timezone)}</p>
          <HourlyCards hours={hours} modelHours={modelHours} timeZone={bundle.timezone} units={units} />
        </section>
      )}
      <ModelCompareChart />
      {bundle && (
        <DailyBlock
          days={bundle.daily}
          week={week}
          units={units}
          timeZone={bundle.timezone}
          activeModel={bundle.modelId}
          coolingText={coolingSentence(cooling)}
        />
      )}
      {forecast.isError && !bundle && <p className="text-sm text-muted">暂时拿不到预报，请检查网络。缓存里的数据会在恢复后继续用。</p>}
      <Attribution lines={bundle?.attribution ?? ['预报数据 Open-Meteo.com（CC BY 4.0）']} />
    </div>
  )
}

function SectionTitle({ title, extra }: { title: string; extra?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h3 className="text-[13px] font-medium tracking-wide text-muted">{title}</h3>
      {extra && <span className="text-[11px] text-muted">{extra}</span>}
    </div>
  )
}

function CurrentBlock({
  bundle,
  units,
  takeaway,
  loading,
  status,
  source,
}: {
  bundle?: WeatherBundle
  units: Units
  takeaway: string
  loading: boolean
  status: string
  source: string
}) {
  if (loading || !bundle) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-4 w-24 rounded bg-slate-400/20" />
        <div className="h-16 w-40 rounded bg-slate-400/20" />
        <div className="h-12 rounded-2xl bg-slate-400/15" />
      </div>
    )
  }
  const current = bundle.current
  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-start">
            <span className="text-hero tnum">{formatTemp(current.temperature, units, false)}</span>
            <span className="mt-2 text-3xl font-light text-muted">°</span>
          </div>
          <p className="mt-1 text-[15px]">{current.weatherText}</p>
        </div>
        <WeatherIcon name={current.icon} size={72} />
      </div>
      {takeaway && <p className="mt-4 rounded-2xl bg-slate-500/10 px-3 py-2.5 text-sm leading-relaxed">{takeaway}</p>}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <Metric label="体感" value={formatTemp(current.apparentTemperature, units)} />
        <Metric label="湿度" value={`${Math.round(current.humidity)}%`} />
        <Metric label="风" value={`${windDirection(current.windDirection)} ${formatWind(current.windSpeed, units)}`} />
        <Metric label="气压" value={`${Math.round(current.pressure)} hPa`} />
      </div>
      <p className="mt-4 text-[11px] text-muted">
        {source} · {status}
      </p>
    </section>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted">{label}</div>
      <div className="tnum text-sm">{value}</div>
    </div>
  )
}

function AqiBlock({ usAqi, pm25, pm10 }: { usAqi: number; pm25: number | null; pm10: number | null }) {
  const meta = aqiMeta(usAqi)
  return (
    <section className="flex items-center gap-4">
      <div className="grid h-14 w-14 place-items-center rounded-2xl text-white tnum text-lg" style={{ background: meta.color }}>
        {Math.round(usAqi)}
      </div>
      <div className="min-w-0">
        <div className="text-sm">空气 {meta.label}</div>
        <div className="tnum text-[12px] text-muted">
          PM2.5 {pm25 == null ? '—' : Math.round(pm25)} · PM10 {pm10 == null ? '—' : Math.round(pm10)} · 美国 AQI
        </div>
      </div>
    </section>
  )
}

function DailyBlock({
  days,
  week,
  units,
  timeZone,
  activeModel,
  coolingText,
}: {
  days: DayPoint[]
  week: ModelWeekDay[]
  units: Units
  timeZone: string
  activeModel?: string
  coolingText: string | null
}) {
  const [shown, setShown] = useState<string[]>(COMPARE_MODELS.map((model) => model.id))
  const lows = days.map((day) => day.tempMin)
  const highs = days.map((day) => day.tempMax)
  const floor = Math.min(...lows)
  const ceil = Math.max(...highs)
  const now = new Date()
  return (
    <section>
      <SectionTitle title="7 天" extra="主预报与五家模式" />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {COMPARE_MODELS.map((model) => {
          const on = shown.includes(model.id)
          return (
            <button
              key={model.id}
              type="button"
              className="chip"
              data-on={on}
              onClick={() => setShown((current) => (current.includes(model.id) ? current.filter((id) => id !== model.id) : [...current, model.id]))}
            >
              {model.name}
            </button>
          )
        })}
      </div>
      {coolingText && <p className="mb-3 text-sm leading-relaxed">{coolingText}</p>}
      <div className="flex flex-col gap-3.5">
        {days.map((day, index) => {
          const modelDay = week.find((item) => item.date === day.date)
          const previous = index > 0 ? days[index - 1].tempMin : null
          const sentence = dailyTakeaway({
            date: day.date,
            now,
            timeZone,
            precipProbability: day.precipProbability,
            tempMin: day.tempMin,
            tempMax: day.tempMax,
            previousMin: previous,
            weatherCode: day.weatherCode,
            agreement: modelDay?.consensus.agreement,
            weekendCooling: modelDay ? modelDay.consensus.agreement !== '高一致' && previous != null && previous - day.tempMin >= 3 && isWeekend(day.date) : false,
          })
          return (
            <div key={day.date} className="grid grid-cols-[52px_28px_1fr_auto] items-center gap-2">
              <div>
                <div className="text-sm">{index === 0 ? '今天' : formatWeekday(day.date, timeZone)}</div>
                <div className="text-[10px] text-muted">{modelDay?.consensus.agreement ?? ''}</div>
              </div>
              <WeatherIcon name={day.icon} size={26} />
              <div className="min-w-0">
                <RangeBar min={day.tempMin} max={day.tempMax} low={floor} high={ceil} />
                <p className="mt-1 text-[12px] leading-snug text-muted">{sentence}</p>
                {shown.length > 0 && modelDay && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                    {COMPARE_MODELS.filter((model) => shown.includes(model.id)).map((model) => {
                      const value = modelDay.byModel[model.id]
                      if (!value || value.tempMin == null || value.tempMax == null) return <span key={model.id}>{model.name} —</span>
                      return (
                        <span key={model.id} className={cn('tnum', activeModel === model.id && 'text-accent')}>
                          {model.name} {formatTemp(value.tempMin, units, false)}/{formatTemp(value.tempMax, units, false)}
                          {value.precipProb != null ? ` · ${Math.round(value.precipProb)}%` : ''}
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>
              <div className="tnum text-right text-sm leading-tight">
                <div>{formatTemp(day.tempMax, units, false)}°</div>
                <div className="text-muted">{formatTemp(day.tempMin, units, false)}°</div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function isWeekend(dateIso: string): boolean {
  const day = new Date(`${dateIso}T12:00:00Z`).getUTCDay()
  return day === 0 || day === 6
}

function RangeBar({ min, max, low, high }: { min: number; max: number; low: number; high: number }) {
  const span = Math.max(0.5, high - low)
  const left = ((min - low) / span) * 100
  const width = Math.max(6, ((max - min) / span) * 100)
  return (
    <div className="relative h-1.5 rounded-full bg-slate-400/20">
      <div
        className="absolute inset-y-0 rounded-full"
        style={{
          left: `${Math.min(96, Math.max(0, left))}%`,
          width: `${Math.min(100 - left, width)}%`,
          background: 'linear-gradient(90deg, #38bdf8, #fb923c)',
        }}
      />
    </div>
  )
}

function Attribution({ lines }: { lines: string[] }) {
  return (
    <footer className="space-y-1 text-[11px] leading-relaxed text-muted">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>
        空气质量 CAMS / Open-Meteo。云图{' '}
        <a className="underline decoration-slate-400/40" href="https://earthdata.nasa.gov/" target="_blank" rel="noreferrer">
          NASA GIBS
        </a>
        。雷达{' '}
        <a className="underline decoration-slate-400/40" href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">
          Weather data by RainViewer
        </a>
        。
      </p>
    </footer>
  )
}

export function precipCaption(mm: number, units: Units): string {
  return formatPrecip(mm, units)
}
