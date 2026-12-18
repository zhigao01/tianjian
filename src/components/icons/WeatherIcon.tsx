import type { IconKey } from '@/types/weather'

function Sun() {
  return (
    <g>
      <circle cx="24" cy="24" r="8" fill="#f5b942" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <line
          key={deg}
          x1="24"
          y1="8"
          x2="24"
          y2="4.5"
          stroke="#f5b942"
          strokeWidth="2.2"
          strokeLinecap="round"
          transform={`rotate(${deg} 24 24)`}
        />
      ))}
    </g>
  )
}

function Moon() {
  return <path d="M27 8.5a11 11 0 1 0 8.2 16.8A8.5 8.5 0 1 1 27 8.5z" fill="currentColor" />
}

function Cloud({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return <path transform={`translate(${x} ${y})`} d="M15 32h18.5a6.8 6.8 0 0 0 .6-13.6 8.6 8.6 0 0 0-16.5-2.2 5.8 5.8 0 0 0-2.6 15.8z" className="fill-slate-600 dark:fill-slate-100" />
}

export function WeatherIcon({ name, size = 32 }: { name: IconKey; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0 text-ink">
      {name === 'clear-day' && <Sun />}
      {name === 'clear-night' && <Moon />}
      {(name === 'partly-day' || name === 'partly-night') && (
        <g>
          {name === 'partly-day' ? (
            <g transform="translate(8 -6) scale(.72)">
              <Sun />
            </g>
          ) : (
            <g transform="translate(10 -4) scale(.7)">
              <Moon />
            </g>
          )}
          <Cloud y={4} />
        </g>
      )}
      {name === 'cloudy' && <Cloud />}
      {name === 'fog' && (
        <g>
          <Cloud y={-4} />
          {[30, 35, 40].map((y) => (
            <line key={y} x1="12" x2="36" y1={y} y2={y} className="stroke-slate-500 dark:stroke-slate-300" strokeWidth="1.8" strokeLinecap="round" />
          ))}
        </g>
      )}
      {(name === 'drizzle' || name === 'rain' || name === 'heavy-rain') && (
        <g>
          <Cloud y={-4} />
          {(name === 'heavy-rain' ? [14, 22, 30, 38] : name === 'rain' ? [16, 24, 32] : [18, 28]).map((x, index) => (
            <line
              key={x}
              x1={x}
              x2={x - 2}
              y1={33 + (index % 2)}
              y2={name === 'drizzle' ? 39 : 42}
              stroke={name === 'heavy-rain' ? '#2563eb' : '#3b82f6'}
              strokeWidth={name === 'drizzle' ? 1.6 : 2.2}
              strokeLinecap="round"
            />
          ))}
        </g>
      )}
      {name === 'snow' && (
        <g>
          <Cloud y={-6} />
          {[16, 24, 32].map((x) => (
            <g key={x} transform={`translate(${x} 38)`} stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round">
              <line x1="0" y1="-3.2" x2="0" y2="3.2" />
              <line x1="-3" y1="-1.5" x2="3" y2="1.5" />
              <line x1="-3" y1="1.5" x2="3" y2="-1.5" />
            </g>
          ))}
        </g>
      )}
      {name === 'sleet' && (
        <g>
          <Cloud y={-6} />
          <line x1="18" y1="33" x2="16" y2="42" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" />
          <g transform="translate(30 38)" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round">
            <line x1="0" y1="-3" x2="0" y2="3" />
            <line x1="-2.6" y1="-1.4" x2="2.6" y2="1.4" />
            <line x1="-2.6" y1="1.4" x2="2.6" y2="-1.4" />
          </g>
        </g>
      )}
      {name === 'thunder' && (
        <g>
          <Cloud y={-6} />
          <path d="M26 30h-6l2 6h-5l8 10-2-7h5z" fill="#f5b942" />
        </g>
      )}
      {name === 'wind' && (
        <g fill="none" className="stroke-slate-600 dark:stroke-slate-100" strokeWidth="2.2" strokeLinecap="round">
          <path d="M10 18h20a4 4 0 1 0-4-4" />
          <path d="M8 24h24a4 4 0 1 1-4 4" />
          <path d="M12 30h12" />
        </g>
      )}
    </svg>
  )
}

export function UiIcon({ name, size = 18 }: { name: 'locate' | 'search' | 'layers' | 'settings' | 'sun' | 'moon' | 'auto' | 'close' | 'play' | 'pause' | 'chevron' | 'plus' | 'minus'; size?: number }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {name === 'locate' && (
        <g {...common}>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21" />
        </g>
      )}
      {name === 'search' && (
        <g {...common}>
          <circle cx="11" cy="11" r="6" />
          <path d="M16 16l4 4" />
        </g>
      )}
      {name === 'layers' && (
        <g {...common}>
          <path d="M12 4l8 4-8 4-8-4 8-4z" />
          <path d="M4 12l8 4 8-4" />
          <path d="M4 16l8 4 8-4" />
        </g>
      )}
      {name === 'settings' && (
        <g {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3.5v2.2M12 18.3V20.5M3.5 12h2.2M18.3 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" />
        </g>
      )}
      {name === 'sun' && (
        <g {...common}>
          <circle cx="12" cy="12" r="3.4" />
          <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" />
        </g>
      )}
      {name === 'moon' && <path d="M15 3.5a7.5 7.5 0 1 0 5.8 12.2A6.2 6.2 0 1 1 15 3.5z" fill="currentColor" />}
      {name === 'auto' && (
        <g {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" />
        </g>
      )}
      {name === 'close' && (
        <g {...common}>
          <path d="M6 6l12 12M18 6 6 18" />
        </g>
      )}
      {name === 'play' && <path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" />}
      {name === 'pause' && (
        <g fill="currentColor">
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </g>
      )}
      {name === 'chevron' && (
        <g {...common}>
          <path d="M9 6l6 6-6 6" />
        </g>
      )}
      {name === 'plus' && (
        <g {...common}>
          <path d="M12 6v12M6 12h12" />
        </g>
      )}
      {name === 'minus' && (
        <g {...common}>
          <path d="M6 12h12" />
        </g>
      )}
    </svg>
  )
}
