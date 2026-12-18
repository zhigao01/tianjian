import type { Units } from '@/types/weather'

export function formatTemp(celsius: number, units: Units, withUnit = true): string {
  const value = units === 'imperial' ? (celsius * 9) / 5 + 32 : celsius
  const rounded = Math.round(value)
  const text = Object.is(rounded, -0) ? '0' : String(rounded)
  return withUnit ? `${text}°` : text
}

export function formatTempPair(min: number, max: number, units: Units): string {
  return `${formatTemp(min, units, false)}° / ${formatTemp(max, units, false)}°`
}

export function formatWind(kmh: number, units: Units): string {
  if (units === 'imperial') return `${Math.round(kmh / 1.609)} mph`
  return `${Math.round(kmh)} km/h`
}

export function formatPrecip(mm: number, units: Units): string {
  if (units === 'imperial') {
    const inches = mm / 25.4
    return `${inches >= 1 ? inches.toFixed(1) : inches.toFixed(2)} in`
  }
  return `${mm >= 10 ? Math.round(mm) : mm.toFixed(1)} mm`
}

export function windDirection(degrees: number): string {
  const labels = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
  const index = Math.round(degrees / 45) % 8
  return labels[index] ?? '北'
}

export function formatHour(iso: string, timeZone: string): string {
  const text = new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
  return text.replace('24:', '00:')
}

export function formatClock(epochMs: number, timeZone = 'Asia/Shanghai'): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(epochMs))
}

export function formatWeekday(dateIso: string, timeZone: string): string {
  const noon = new Date(`${dateIso}T12:00:00+08:00`)
  return new Intl.DateTimeFormat('zh-CN', { timeZone, weekday: 'short' }).format(noon)
}
