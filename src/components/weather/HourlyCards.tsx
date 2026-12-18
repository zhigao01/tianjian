import { useMemo } from 'react'
import type { ModelHour } from '@/providers/openMeteo'
import type { HourPoint, Units } from '@/types/weather'
import { formatSpread, hourBucket, hourlyTemperatureSpread, spreadIsWide } from '@/core/modelEnsemble'
import { cn } from '@/lib/cn'
import { formatHour, formatTemp } from '@/lib/units'
import { WeatherIcon } from '@/components/icons/WeatherIcon'

export function HourlyCards({
  hours,
  modelHours,
  timeZone,
  units,
}: {
  hours: HourPoint[]
  modelHours: ModelHour[]
  timeZone: string
  units: Units
}) {
  const spreads = useMemo(() => {
    const map = new Map<string, number | null>()
    for (const hour of modelHours) map.set(hourBucket(hour.time), hourlyTemperatureSpread(hour.models))
    return map
  }, [modelHours])
  return (
    <div className="h-scroll -mx-1 flex gap-1.5 pb-1" data-testid="hourly-cards" data-hourly-scroll>
      {hours.map((hour) => {
        const spread = spreads.get(hourBucket(hour.time)) ?? null
        const wide = spread != null && spreadIsWide(spread)
        const pop = hour.precipProbability
        return (
          <div key={hour.time} data-testid="hourly-card" className="flex h-[128px] w-[4.6rem] shrink-0 flex-col items-center rounded-2xl bg-slate-500/[0.06] px-1 py-2">
            <span className="tnum text-[11px] text-muted">{formatHour(hour.time, timeZone)}</span>
            <span className="mt-1">
              <WeatherIcon name={hour.icon} size={22} />
            </span>
            <span className="tnum mt-0.5 text-sm">{formatTemp(hour.temperature, units)}</span>
            <span className="tnum text-[10px] text-muted">{pop != null ? `${Math.round(pop)}%` : hour.precipitation > 0 ? hour.precipitation.toFixed(1) : '—'}</span>
            <span
              className={cn(
                'tnum mt-auto min-h-[14px] text-[11px]',
                spread == null ? '' : wide ? 'font-medium text-orange-700 dark:text-orange-300' : 'text-muted',
              )}
              data-testid={spread == null ? undefined : 'hourly-spread'}
              data-wide={wide ? 'true' : 'false'}
            >
              {spread == null ? '' : formatSpread(spread, units)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
