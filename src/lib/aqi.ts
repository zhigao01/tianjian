export function aqiMeta(usAqi: number): { label: string; color: string } {
  if (usAqi <= 50) return { label: '优', color: '#16a34a' }
  if (usAqi <= 100) return { label: '良', color: '#65a30d' }
  if (usAqi <= 150) return { label: '轻度污染', color: '#d97706' }
  if (usAqi <= 200) return { label: '中度污染', color: '#ea580c' }
  if (usAqi <= 300) return { label: '重度污染', color: '#dc2626' }
  return { label: '严重污染', color: '#7f1d1d' }
}
