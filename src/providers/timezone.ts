export function timezoneFor(latitude: number, longitude: number): { timeZone: string; offsetSeconds: number } {
  if (longitude >= 120 && longitude < 122.1 && latitude >= 21.5 && latitude <= 26.5) {
    return { timeZone: 'Asia/Taipei', offsetSeconds: 8 * 3600 }
  }
  if (longitude >= 124 && longitude < 132.2 && latitude >= 33 && latitude <= 43.2) {
    return { timeZone: 'Asia/Seoul', offsetSeconds: 9 * 3600 }
  }
  if (longitude >= 128 && longitude <= 146 && latitude >= 30 && latitude <= 46.5) {
    return { timeZone: 'Asia/Tokyo', offsetSeconds: 9 * 3600 }
  }
  if (longitude >= 73 && longitude <= 135 && latitude >= 3 && latitude <= 54) {
    return { timeZone: 'Asia/Shanghai', offsetSeconds: 8 * 3600 }
  }
  const hours = Math.max(-12, Math.min(14, Math.round(longitude / 15)))
  return { timeZone: 'UTC', offsetSeconds: hours * 3600 }
}
