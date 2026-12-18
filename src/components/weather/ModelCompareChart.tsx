import { useMemo, useState } from 'react'
import {
  CHART_MODELS,
  MET_SERIES,
  buildCompareRows,
  formatSpread,
  spreadIsWide,
  type EnsembleMetric,
} from '@/core/modelEnsemble'
import { cn } from '@/lib/cn'
import { formatHour, formatTemp } from '@/lib/units'
import { useMetSeries, useModelWeek } from '@/hooks/useForecast'
import { useAppStore } from '@/store/useAppStore'

const METRICS: Array<{ id: EnsembleMetric; label: string }> = [
  { id: 'temperature', label: '气温' },
  { id: 'precipitation', label: '降水量' },
  { id: 'precipProbability', label: '降水概率' },
]

export function ModelCompareChart() {
  const units = useAppStore((state) => state.units)
  const models = useModelWeek()
  const met = useMetSeries()
  const [metric, setMetric] = useState<EnsembleMetric>('temperature')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const timeZone = models.data?.timezone ?? 'Asia/Shanghai'
  const rows = useMemo(
    () => buildCompareRows(models.data?.hours ?? [], metric, met.data ?? null),
    [models.data, metric, met.data],
  )
  const modelOnline = (id: string) => rows.some((row) => row.byModel[id] != null)
  const metOnline = met.isSuccess && rows.some((row) => row.met != null)
  const shown = (id: string, online: boolean) => overrides[id] ?? online
  const metShown = overrides[MET_SERIES.id] ?? false
  const toggle = (id: string, fallback: boolean) => {
    setOverrides((current) => ({ ...current, [id]: !(current[id] ?? fallback) }))
  }

  return (
    <section data-testid="model-compare">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-medium tracking-wide text-muted">五模式对照</h3>
        <span className="text-[11px] text-muted">48 小时 · MET 不计入平均</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex h-9 rounded-full bg-slate-500/10 p-0.5" role="tablist" aria-label="对照要素">
          {METRICS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={metric === item.id}
              data-testid={`metric-${item.id}`}
              className={cn('h-full rounded-full px-3 text-sm', metric === item.id ? 'bg-[rgb(var(--glass))] shadow-sm' : 'text-muted')}
              onClick={() => setMetric(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex h-9 rounded-full bg-slate-500/10 p-0.5" role="tablist" aria-label="对照形式">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'chart'}
            data-testid="view-chart"
            className={cn('h-full rounded-full px-3 text-sm', view === 'chart' ? 'bg-[rgb(var(--glass))] shadow-sm' : 'text-muted')}
            onClick={() => setView('chart')}
          >
            曲线
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'table'}
            data-testid="view-table"
            className={cn('h-full rounded-full px-3 text-sm', view === 'table' ? 'bg-[rgb(var(--glass))] shadow-sm' : 'text-muted')}
            onClick={() => setView('table')}
          >
            表格
          </button>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {CHART_MODELS.map((model) => {
          const online = modelOnline(model.id)
          const on = shown(model.id, online)
          return (
            <button
              key={model.id}
              type="button"
              className={cn('chip inline-flex items-center gap-1.5', !online && 'opacity-50')}
              data-testid={`model-pill-${model.id}`}
              data-on={on ? 'true' : 'false'}
              data-online={online ? 'true' : 'false'}
              aria-pressed={on}
              title={online ? '在线' : '暂无这项数据'}
              onClick={() => toggle(model.id, online)}
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: online ? model.color : '#94a3b8' }} />
              {model.name}
            </button>
          )
        })}
        <span className="mx-0.5 h-4 w-px bg-slate-400/30" aria-hidden />
        <button
          type="button"
          className={cn('chip inline-flex items-center gap-1.5', !metOnline && 'opacity-50')}
          data-testid="model-pill-met"
          data-on={metShown ? 'true' : 'false'}
          data-online={metOnline ? 'true' : 'false'}
          aria-pressed={metShown}
          title={met.isLoading ? '正在获取 MET' : metOnline ? '在线，不计入五模式平均' : '暂无这项数据'}
          onClick={() => toggle(MET_SERIES.id, false)}
        >
          <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: metOnline ? MET_SERIES.color : '#94a3b8' }} />
          MET
        </button>
        <span className="inline-flex items-center gap-1.5 pl-1 text-[12px] text-muted">
          <svg width="28" height="10" aria-hidden="true">
            <line x1="1" y1="5" x2="27" y2="5" stroke="currentColor" strokeWidth="2" strokeDasharray="5 3" />
          </svg>
          平均 五模式
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
          <span className="inline-block h-2.5 w-4 rounded-sm bg-slate-400/25" />
          范围
        </span>
      </div>
      {models.isLoading && !models.data ? (
        <div className="h-44 animate-pulse rounded-2xl bg-slate-400/10" />
      ) : models.isError && !models.data ? (
        <p className="text-sm text-muted">模式对照暂时没有返回。</p>
      ) : view === 'table' ? (
        <CompareTable rows={rows} metric={metric} units={units} timeZone={timeZone} shown={shown} modelOnline={modelOnline} metShown={metShown} />
      ) : (
        <CompareSvg
          rows={rows}
          metric={metric}
          units={units}
          timeZone={timeZone}
          shown={(id) => shown(id, modelOnline(id))}
          metShown={metShown}
        />
      )}
    </section>
  )
}

function CompareSvg({
  rows,
  metric,
  units,
  timeZone,
  shown,
  metShown,
}: {
  rows: ReturnType<typeof buildCompareRows>
  metric: EnsembleMetric
  units: 'metric' | 'imperial'
  timeZone: string
  shown: (id: string) => boolean
  metShown: boolean
}) {
  const scale = (value: number) => (metric === 'temperature' && units === 'imperial' ? (value * 9) / 5 + 32 : value)
  const samples: number[] = []
  for (const row of rows) {
    if (row.min != null) samples.push(scale(row.min))
    if (row.max != null) samples.push(scale(row.max))
    if (row.mean != null) samples.push(scale(row.mean))
    for (const model of CHART_MODELS) {
      if (!shown(model.id)) continue
      const value = row.byModel[model.id]
      if (value != null) samples.push(scale(value))
    }
    if (metShown && row.met != null) samples.push(scale(row.met))
  }
  if (!rows.length || !samples.length) {
    return <p className="text-sm text-muted">这 48 小时里没有这项数据。</p>
  }
  const width = Math.max(640, rows.length * 28)
  const height = 228
  const pad = { l: 40, r: 12, t: 18, b: 26 }
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  const min = Math.min(...samples)
  const max = Math.max(...samples)
  const span = Math.max(metric === 'temperature' ? 1 : 0.5, max - min)
  const padY = span * 0.12
  let yMin = min - padY
  let yMax = max + padY
  if (metric !== 'temperature' && min >= 0) yMin = 0
  if (yMax <= yMin) yMax = yMin + 1
  const xAt = (index: number) => pad.l + (rows.length <= 1 ? innerW / 2 : (index * innerW) / (rows.length - 1))
  const yAt = (value: number) => pad.t + (1 - (value - yMin) / (yMax - yMin)) * innerH
  const tickCount = 4
  const ticks = Array.from({ length: tickCount }, (_, index) => yMin + ((yMax - yMin) * index) / (tickCount - 1))
  const band = bandPaths(
    rows.map((row, index) => {
      if (row.min == null || row.max == null || row.spread == null) return null
      return { x: xAt(index), top: yAt(scale(row.max)), bottom: yAt(scale(row.min)) }
    }),
  )
  const mean = seriesPaths(rows.map((row, index) => (row.mean == null ? null : { x: xAt(index), y: yAt(scale(row.mean)) })))
  const metLine = seriesPaths(rows.map((row, index) => (row.met == null ? null : { x: xAt(index), y: yAt(scale(row.met)) })))
  return (
    <div className="h-scroll pb-1" data-testid="model-chart" data-hourly-scroll>
      <svg width={width} height={height} role="img" aria-label="五模式 48 小时对照" className="tnum">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={width - pad.r} y1={yAt(tick)} y2={yAt(tick)} stroke="currentColor" strokeOpacity="0.08" />
            <text x={pad.l - 6} y={yAt(tick) + 3} textAnchor="end" fontSize="10" fill="rgb(var(--muted))" className="tnum">
              {tickText(tick, metric)}
            </text>
          </g>
        ))}
        <g data-testid="day-boundary">
          {rows.map((row, index) => {
            if (localHour(row.time, timeZone) !== 0) return null
            const x = xAt(index)
            return (
              <g key={row.time}>
                <line x1={x} x2={x} y1={pad.t} y2={height - pad.b} stroke="currentColor" strokeOpacity="0.28" strokeDasharray="2 4" />
                <text x={x + (x > width - 48 ? -4 : 4)} y={pad.t + 10} textAnchor={x > width - 48 ? 'end' : 'start'} fontSize="10" fill="rgb(var(--muted))" className="tnum">
                  {localDate(row.time, timeZone)}
                </text>
              </g>
            )
          })}
        </g>
        <g data-testid="spread-band">
          {band.map((path) => (
            <path key={path} d={path} fill="rgb(148 163 184 / 0.22)" stroke="none" />
          ))}
        </g>
        {CHART_MODELS.map((model) => {
          if (!shown(model.id)) return null
          const geometry = seriesPaths(rows.map((row, index) => {
            const value = row.byModel[model.id]
            return value == null ? null : { x: xAt(index), y: yAt(scale(value)) }
          }))
          return (
            <g key={model.id} data-testid={`model-line-${model.id}`}>
              {geometry.paths.map((path) => (
                <path key={path} d={path} fill="none" stroke={model.color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {geometry.dots.map((dot) => (
                <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r="2" fill={model.color} />
              ))}
            </g>
          )
        })}
        {metShown && (
          <g data-testid="model-line-met">
            {metLine.paths.map((path) => (
              <path key={path} d={path} fill="none" stroke={MET_SERIES.color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {metLine.dots.map((dot) => (
              <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r="2" fill={MET_SERIES.color} />
            ))}
          </g>
        )}
        <g data-testid="model-mean">
          {mean.paths.map((path) => (
            <path key={path} d={path} fill="none" stroke="currentColor" strokeWidth="2.35" strokeDasharray="6 4" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {mean.dots.map((dot) => (
            <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r="2.4" fill="currentColor" />
          ))}
        </g>
        {rows.map((row, index) =>
          index % 6 === 0 ? (
            <text key={row.time} x={xAt(index)} y={height - 6} textAnchor="middle" fontSize="10" fill="rgb(var(--muted))" className="tnum">
              {formatHour(row.time, timeZone)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  )
}

function CompareTable({
  rows,
  metric,
  units,
  timeZone,
  shown,
  modelOnline,
  metShown,
}: {
  rows: ReturnType<typeof buildCompareRows>
  metric: EnsembleMetric
  units: 'metric' | 'imperial'
  timeZone: string
  shown: (id: string, online: boolean) => boolean
  modelOnline: (id: string) => boolean
  metShown: boolean
}) {
  const columns = CHART_MODELS.filter((model) => shown(model.id, modelOnline(model.id)))
  return (
    <div className="h-scroll" data-testid="model-table" data-hourly-scroll>
      <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
        <thead>
          <tr>
            <th className="bg-[rgb(var(--page))] px-2 py-1.5 font-medium text-muted">时间</th>
            {columns.map((model) => (
              <th key={model.id} className="bg-[rgb(var(--page))] px-2 py-1.5 font-medium" style={{ color: model.color }}>
                {model.name}
              </th>
            ))}
            <th className="bg-[rgb(var(--page))] px-2 py-1.5 font-medium">平均</th>
            {metric === 'temperature' && <th className="bg-[rgb(var(--page))] px-2 py-1.5 font-medium text-muted">差</th>}
            {metShown && <th className="bg-[rgb(var(--page))] px-2 py-1.5 font-medium" style={{ color: MET_SERIES.color }}>MET</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.time} className="border-t border-slate-400/10">
              <td className="tnum px-2 py-1 text-muted">{formatHour(row.time, timeZone)}</td>
              {columns.map((model) => (
                <td key={model.id} className="tnum px-2 py-1">
                  {cell(metric, row.byModel[model.id], units)}
                </td>
              ))}
              <td className="tnum px-2 py-1 font-medium">{cell(metric, row.mean, units)}</td>
              {metric === 'temperature' && (
                <td className={cn('tnum px-2 py-1', row.spread != null && spreadIsWide(row.spread) ? 'text-orange-700 dark:text-orange-300' : 'text-muted')}>
                  {row.spread == null ? '—' : formatSpread(row.spread, units)}
                </td>
              )}
              {metShown && <td className="tnum px-2 py-1">{cell(metric, row.met, units)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function cell(metric: EnsembleMetric, value: number | null, units: 'metric' | 'imperial'): string {
  if (value == null) return '—'
  if (metric === 'temperature') return formatTemp(value, units)
  if (metric === 'precipitation') return value >= 10 ? value.toFixed(0) : value.toFixed(1)
  return `${Math.round(value)}%`
}

function tickText(value: number, metric: EnsembleMetric): string {
  if (metric === 'temperature') return `${Math.round(value)}°`
  if (metric === 'precipProbability') return `${Math.round(value)}%`
  return value >= 10 ? `${Math.round(value)}` : value.toFixed(1)
}

function localHour(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  let hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0')
  if (hour === 24) hour = 0
  return hour
}

function localDate(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  return `${month}/${day}`
}

function seriesPaths(points: Array<{ x: number; y: number } | null>): { paths: string[]; dots: Array<{ x: number; y: number }> } {
  const paths: string[] = []
  const dots: Array<{ x: number; y: number }> = []
  let run: Array<{ x: number; y: number }> = []
  const flush = () => {
    if (run.length === 1) dots.push(run[0])
    else if (run.length >= 2) paths.push(run.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' '))
    run = []
  }
  for (const point of points) {
    if (!point) flush()
    else run.push(point)
  }
  flush()
  return { paths, dots }
}

function bandPaths(points: Array<{ x: number; top: number; bottom: number } | null>): string[] {
  const paths: string[] = []
  let run: Array<{ x: number; top: number; bottom: number }> = []
  const flush = () => {
    if (run.length >= 2) {
      const upper = run.map((point) => `${point.x.toFixed(1)},${point.top.toFixed(1)}`).join(' ')
      const lower = [...run].reverse().map((point) => `${point.x.toFixed(1)},${point.bottom.toFixed(1)}`).join(' ')
      paths.push(`M ${upper} L ${lower} Z`)
    }
    run = []
  }
  for (const point of points) {
    if (!point) flush()
    else run.push(point)
  }
  flush()
  return paths
}
