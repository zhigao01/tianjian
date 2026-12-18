import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SEARCH_DEBOUNCE_MS, SUGGESTED_PLACES, mergeSelectedPlace, searchPlaces } from '@/geo/geocode'
import { resolveAdministrativePlace } from '@/geo/reverseGeocode'
import { SELECTABLE_MODELS } from '@/providers/models'
import type { Place, ProviderId } from '@/types/weather'
import { useAppStore, type ThemeMode } from '@/store/useAppStore'
import { UiIcon } from '@/components/icons/WeatherIcon'
import { TianjianMark } from '@/components/brand/TianjianMark'
import { cn } from '@/lib/cn'

const PROVIDERS: Array<{ id: ProviderId; name: string; hint: string }> = [
  { id: 'open-meteo', name: 'Open-Meteo', hint: '免费，可切换模式' },
  { id: 'met-norway', name: 'MET Norway', hint: '挪威气象，无需密钥' },
  { id: 'openweather', name: 'OpenWeather', hint: '需要密钥' },
  { id: 'weatherapi', name: 'WeatherAPI', hint: '需要密钥，约 3 天' },
  { id: 'qweather', name: '和风天气', hint: '需要密钥和专属 Host' },
]

export function SearchSheet() {
  const open = useAppStore((state) => state.searchOpen)
  const recent = useAppStore((state) => state.recent)
  const rememberPlace = useAppStore((state) => state.rememberPlace)
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query, SEARCH_DEBOUNCE_MS)
  const results = useQuery({
    queryKey: ['geocode', debounced],
    enabled: open && debounced.trim().length > 0,
    queryFn: ({ signal }) => searchPlaces(debounced, signal),
    staleTime: 10 * 60 * 1000,
  })
  useEffect(() => {
    if (!open) setQuery('')
  }, [open])
  if (!open) return null
  const suggestions = debounced.trim() ? (results.data ?? []) : recent.length ? recent : SUGGESTED_PLACES
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 p-3 sm:p-6" onClick={() => useAppStore.getState().setSearchOpen(false)}>
      <div
        className="mx-auto flex h-[min(680px,calc(100dvh-24px))] w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-[rgb(var(--page))] shadow-hud"
        style={{ marginTop: 'max(0px, var(--sat))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 pt-3">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-slate-500/10 px-3">
            <UiIcon name="search" />
            <input
              autoFocus
              value={query}
              placeholder="搜县、乡、镇、村或城市"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button type="button" aria-label="关闭搜索" className="icon-btn" onClick={() => useAppStore.getState().setSearchOpen(false)}>
            <UiIcon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {suggestions.map((item) => (
            <button
              key={`${item.name}-${item.latitude.toFixed(3)}-${item.longitude.toFixed(3)}`}
              type="button"
              className="flex min-h-11 w-full flex-col justify-center rounded-2xl px-3 py-2 text-left"
              onClick={() => choosePlace(item, rememberPlace)}
            >
              <span className="text-sm">{item.name}</span>
              <span className="text-[12px] text-muted">{[item.admin, item.country].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
          {debounced.trim() && results.isFetching && <p className="px-3 py-2 text-sm text-muted">正在找县、乡、村…</p>}
          {debounced.trim() && results.data && results.data.length === 0 && <p className="px-3 py-2 text-sm text-muted">没有匹配的地点</p>}
        </div>
      </div>
    </div>
  )
}

function choosePlace(item: Place, rememberPlace: (place: Place) => void) {
  rememberPlace(item)
  const keys = useAppStore.getState().apiKeys
  void resolveAdministrativePlace(item.latitude, item.longitude, {
    qweatherKey: keys.qweather,
    qweatherHost: keys.qweatherHost,
    amapKey: keys.amap,
  })
    .then((resolved) => {
      const current = useAppStore.getState().place
      if (current.name !== item.name || Math.abs(current.latitude - item.latitude) > 0.05) return
      rememberPlace(mergeSelectedPlace(item, resolved))
    })
    .catch(() => {
      /* the search result already has a usable name */
    })
}

export function SourceMenu() {
  const providerId = useAppStore((state) => state.providerId)
  const setProviderId = useAppStore((state) => state.setProviderId)
  const model = useAppStore((state) => state.openMeteoModel)
  const setModel = useAppStore((state) => state.setOpenMeteoModel)
  const [open, setOpen] = useState(false)
  const current = PROVIDERS.find((item) => item.id === providerId)
  const modelName = SELECTABLE_MODELS.find((item) => item.id === model)?.name
  return (
    <div className="relative">
      <button type="button" aria-label="数据源" className="icon-btn sm:hidden" onClick={() => setOpen((value) => !value)}>
        <span className="text-[11px]">源</span>
      </button>
      <button type="button" className="hidden h-10 max-w-[8.5rem] items-center truncate rounded-full px-2 text-sm sm:flex" onClick={() => setOpen((value) => !value)}>
        {providerId === 'open-meteo' ? modelName : current?.name}
      </button>
      {open && (
        <>
          <button type="button" aria-label="关闭数据源" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="glass absolute right-0 top-12 z-50 w-64 rounded-3xl p-2">
            {PROVIDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn('flex min-h-11 w-full flex-col justify-center rounded-2xl px-3 text-left', providerId === item.id && 'bg-sky-500/10')}
                onClick={() => {
                  setProviderId(item.id)
                  if (item.id !== 'open-meteo') setOpen(false)
                }}
              >
                <span className="text-sm">{item.name}</span>
                <span className="text-[11px] text-muted">{item.hint}</span>
              </button>
            ))}
            {providerId === 'open-meteo' && (
              <div className="mt-1 border-t border-slate-500/10 pt-1">
                {SELECTABLE_MODELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn('flex min-h-11 w-full items-center justify-between rounded-2xl px-3 text-left text-sm', model === item.id && 'text-accent')}
                    onClick={() => {
                      setModel(item.id)
                      setOpen(false)
                    }}
                  >
                    <span>{item.name}</span>
                    <span className="text-[11px] text-muted">{item.detail}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function UnitButton() {
  const units = useAppStore((state) => state.units)
  const setUnits = useAppStore((state) => state.setUnits)
  return (
    <button type="button" className="h-11 rounded-full px-2.5 text-sm tnum" onClick={() => setUnits(units === 'metric' ? 'imperial' : 'metric')}>
      {units === 'metric' ? '°C' : '°F'}
    </button>
  )
}

export function ThemeButton() {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const next: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' }
  const icon = theme === 'light' ? 'sun' : theme === 'dark' ? 'moon' : 'auto'
  return (
    <button type="button" aria-label="主题" className="icon-btn" onClick={() => setTheme(next[theme])}>
      <UiIcon name={icon} />
    </button>
  )
}

export function SettingsModal() {
  const open = useAppStore((state) => state.settingsOpen)
  const setOpen = useAppStore((state) => state.setSettingsOpen)
  const keys = useAppStore((state) => state.apiKeys)
  const setKeys = useAppStore((state) => state.setApiKeys)
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const units = useAppStore((state) => state.units)
  const setUnits = useAppStore((state) => state.setUnits)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/40 p-3 sm:place-items-center" onClick={() => setOpen(false)}>
      <div className="glass max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-[28px] p-5" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg">
            <TianjianMark className="h-7 w-7" />
            天鉴
          </h2>
          <button type="button" aria-label="关闭" className="icon-btn" onClick={() => setOpen(false)}>
            <UiIcon name="close" />
          </button>
        </div>
        <p className="mb-4 text-sm leading-relaxed text-muted">天鉴不填密钥也能看预报、云图、云团和雷达。定位能解析到村、镇、县。密钥只保存在这台设备上。</p>
        <div className="mb-4 flex gap-2">
          {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
            <button key={mode} type="button" className={cn('h-10 flex-1 rounded-full text-sm', theme === mode && 'bg-slate-500/15')} onClick={() => setTheme(mode)}>
              {mode === 'system' ? '跟随系统' : mode === 'light' ? '浅色' : '深色'}
            </button>
          ))}
        </div>
        <button type="button" className="mb-4 h-10 w-full rounded-full bg-slate-500/10 text-sm" onClick={() => setUnits(units === 'metric' ? 'imperial' : 'metric')}>
          单位：{units === 'metric' ? '公制 °C' : '英制 °F'}
        </button>
        <Field label="OpenWeatherMap Key" value={keys.owm} onChange={(owm) => setKeys({ ...keys, owm })} href="https://home.openweathermap.org/api_keys" />
        <Field label="WeatherAPI Key" value={keys.weatherapi} onChange={(weatherapi) => setKeys({ ...keys, weatherapi })} href="https://www.weatherapi.com/signup.aspx" />
        <Field label="和风天气 Key" value={keys.qweather} onChange={(qweather) => setKeys({ ...keys, qweather })} href="https://dev.qweather.com/" />
        <Field label="和风天气 API Host" value={keys.qweatherHost} onChange={(qweatherHost) => setKeys({ ...keys, qweatherHost })} placeholder="https://xxxx.qweatherapi.com" />
        <Field label="高德 Web 服务 Key" value={keys.amap ?? ''} onChange={(amap) => setKeys({ ...keys, amap })} href="https://lbs.amap.com/" placeholder="可选，只用于更细的逆地理" />
        <LlmFields />
      </div>
    </div>
  )
}

function LlmFields() {
  const llm = useAppStore((state) => state.llm)
  const setLlm = useAppStore((state) => state.setLlm)
  return (
    <div className="mt-2 border-t border-slate-500/10 pt-3">
      <h3 className="text-sm font-medium">AI 深度分析接口（可选）</h3>
      <p className="mb-3 mt-1 text-[12px] leading-relaxed text-muted">兼容 OpenAI 的接口，例如 DeepSeek、通义千问、硅基流动。不填也能用内置分析。接口地址、密钥和模型只留在这台设备上。</p>
      <Field label="API Base URL" value={llm.baseUrl} onChange={(baseUrl) => setLlm({ ...llm, baseUrl })} placeholder="https://api.deepseek.com/v1" />
      <Field label="API Key" value={llm.apiKey} onChange={(apiKey) => setLlm({ ...llm, apiKey })} placeholder="可选" />
      <Field label="Model" value={llm.model} onChange={(model) => setLlm({ ...llm, model })} placeholder="deepseek-chat" />
    </div>
  )
}

function Field({ label, value, onChange, href, placeholder }: { label: string; value: string; onChange: (value: string) => void; href?: string; placeholder?: string }) {
  return (
    <label className="mb-3 block text-sm">
      <span className="mb-1 flex items-center justify-between text-[12px] text-muted">
        {label}
        {href && (
          <a className="underline decoration-slate-400/40" href={href} target="_blank" rel="noreferrer">
            获取
          </a>
        )}
      </span>
      <input value={value} placeholder={placeholder} className="h-11 w-full rounded-2xl bg-slate-500/10 px-3 outline-none placeholder:text-muted" onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export function Toasts() {
  const toasts = useAppStore((state) => state.toasts)
  const dismiss = useAppStore((state) => state.dismissToast)
  return (
    <div className="pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2" style={{ bottom: 'calc(16px + var(--sab))' }}>
      {toasts.map((toast) => (
        <button key={toast.id} type="button" className="glass pointer-events-auto max-w-sm rounded-full px-4 py-2 text-sm" onClick={() => dismiss(toast.id)}>
          {toast.text}
        </button>
      ))}
    </div>
  )
}

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}
