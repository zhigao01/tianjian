import type { Place, PlacePrecision } from '@/types/weather'

export interface AdminLevels {
  village?: string
  hamlet?: string
  neighbourhood?: string
  town?: string
  suburb?: string
  county?: string
  district?: string
  city?: string
  province?: string
  country?: string
}

type LevelKind = 'village' | 'township' | 'county' | 'city' | 'province' | 'country'

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed === '[]') return undefined
  return trimmed
}

export function classifyAdminName(name: string): LevelKind | null {
  if (/^(中国|中华人民共和国|China|CN)$/.test(name)) return 'country'
  if (/(特别行政区|自治区|省)$/.test(name)) return 'province'
  if (/(街道|苏木|镇|乡)$/.test(name)) return 'township'
  if (/(嘎查|村|屯|寨)$/.test(name)) return 'village'
  if (/(市辖区|自治县|自治旗|林区|特区|县|区|旗)$/.test(name)) return 'county'
  if (/(自治州|地区|盟|市)$/.test(name)) return 'city'
  return null
}

export function normalizeCountry(value?: string): string | undefined {
  if (!value) return undefined
  if (value === '中华人民共和国' || value === 'China' || value === 'CN') return '中国'
  return value
}

export function precisionRank(precision: PlacePrecision | undefined): number {
  switch (precision) {
    case 'village':
      return 4
    case 'township':
      return 3
    case 'county':
      return 2
    case 'city':
      return 1
    default:
      return 0
  }
}

export function coordinateLabel(latitude: number, longitude: number): string {
  const ns = latitude >= 0 ? '北纬' : '南纬'
  const ew = longitude >= 0 ? '东经' : '西经'
  return `${ns} ${Math.abs(latitude).toFixed(4)}° ${ew} ${Math.abs(longitude).toFixed(4)}°`
}

function first(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => Boolean(value))
}

function dedupe(parts: string[]): string[] {
  const out: string[] = []
  for (const part of parts) {
    const prev = out[out.length - 1]
    if (!prev) {
      out.push(part)
      continue
    }
    if (prev === part) continue
    const bare = (value: string) => value.replace(/(特别行政区|自治区|自治州|自治县|街道|地区|省|市|区|县|镇|乡|旗|盟)$/u, '')
    if (bare(prev) && bare(prev) === bare(part)) {
      if (part.length >= prev.length) out[out.length - 1] = part
      continue
    }
    out.push(part)
  }
  return out
}

function reclassifyCity(levels: AdminLevels): void {
  if (!levels.city) return
  const kind = classifyAdminName(levels.city)
  if (kind === 'county') {
    if (!levels.county) levels.county = levels.city
    levels.county = levels.county || levels.city
    levels.city = undefined
  } else if (kind === 'township') {
    if (!levels.town) levels.town = levels.city
    levels.city = undefined
  } else if (kind === 'village') {
    if (!levels.village) levels.village = levels.city
    levels.city = undefined
  } else if (kind === 'province') {
    if (!levels.province) levels.province = levels.city
    levels.city = undefined
  }
}

function fillFromDisplay(levels: AdminLevels, displayName: string): void {
  const parts = displayName
    .split(/[,，]/u)
    .map((part) => part.trim())
    .filter(Boolean)
  for (const part of parts) {
    const kind = classifyAdminName(part)
    if (kind === 'country') {
      if (!levels.country) levels.country = part
      continue
    }
    if (kind === 'province' && !levels.province) levels.province = part
    if (kind === 'city' && !levels.city) levels.city = part
    if (kind === 'county' && !levels.county && !levels.district) levels.county = part
    if (kind === 'township' && !levels.town && !levels.suburb) levels.town = part
    if (kind === 'village' && !levels.village && !levels.hamlet) levels.village = part
  }
}

/** Turn a Nominatim `address` object into administrative levels. `region` is the prefecture when `city` is actually a county. */
export function levelsFromNominatim(address: unknown, displayName = ''): AdminLevels {
  const row = asRecord(address)
  const region = text(row.region) || text(row.state_district)
  const municipality = text(row.municipality)
  const levels: AdminLevels = {
    village: text(row.village),
    hamlet: text(row.hamlet),
    neighbourhood: text(row.neighbourhood) || text(row.quarter),
    town: text(row.town),
    suburb: text(row.suburb),
    county: text(row.county) || text(row.city_district) || text(row.district),
    city: text(row.city),
    province: text(row.state) || text(row.province),
    country: text(row.country),
  }
  if (!levels.town && municipality && classifyAdminName(municipality) === 'township') levels.town = municipality
  reclassifyCity(levels)
  if (region) {
    const kind = classifyAdminName(region)
    if ((kind === 'city' || kind == null) && !levels.city) levels.city = region
    else if (kind === 'county' && !levels.county) levels.county = region
    else if (kind === 'province' && !levels.province) levels.province = region
  }
  fillFromDisplay(levels, displayName)
  return levels
}

export function levelsFromBigDataCloud(payload: unknown): AdminLevels {
  const data = asRecord(payload)
  const info = asRecord(data.localityInfo)
  const rows = (Array.isArray(info.administrative) ? info.administrative : [])
    .map((row) => {
      const item = asRecord(row)
      return { name: text(item.name), level: Number(item.adminLevel ?? 0) }
    })
    .filter((row): row is { name: string; level: number } => Boolean(row.name))
    .sort((a, b) => a.level - b.level)
  const levels: AdminLevels = {}
  for (const row of rows) {
    const kind = classifyAdminName(row.name) ?? kindFromAdminLevel(row.level)
    assignLevel(levels, kind, row.name)
  }
  const locality = text(data.locality)
  if (locality) assignLevel(levels, classifyAdminName(locality), locality)
  return levels
}

function kindFromAdminLevel(level: number): LevelKind | null {
  if (level <= 2) return 'country'
  if (level <= 4) return 'province'
  if (level === 5) return 'city'
  if (level === 6) return 'county'
  if (level <= 8) return 'township'
  if (level > 8) return 'village'
  return null
}

function assignLevel(levels: AdminLevels, kind: LevelKind | null, name: string): void {
  if (kind === 'country') levels.country = levels.country || name
  else if (kind === 'province' && !levels.province) levels.province = name
  else if (kind === 'city' && !levels.city) levels.city = name
  else if (kind === 'county' && !levels.county) levels.county = name
  else if (kind === 'township' && !levels.town) levels.town = name
  else if (kind === 'village' && !levels.village) levels.village = name
}

export function levelsFromQWeather(payload: unknown): AdminLevels | null {
  const data = asRecord(payload)
  if (data.code != null && String(data.code) !== '200') return null
  const row = Array.isArray(data.location) ? asRecord(data.location[0]) : null
  if (!row) return null
  const name = text(row.name)
  const city = text(row.adm2)
  const province = text(row.adm1)
  const levels: AdminLevels = { province, city, country: text(row.country) }
  if (name && name !== city && name !== province) {
    const kind = classifyAdminName(name)
    if (kind === 'township') levels.town = name
    else if (kind === 'village') levels.village = name
    else levels.county = name
  }
  return levels
}

export function levelsFromAmap(payload: unknown): AdminLevels | null {
  const data = asRecord(payload)
  if (data.status != null && String(data.status) !== '1') return null
  const component = asRecord(asRecord(data.regeocode).addressComponent)
  if (!text(component.province) && !text(component.district) && !text(component.township)) return null
  const city = Array.isArray(component.city) ? undefined : text(component.city)
  const neighborhood = text(asRecord(component.neighborhood).name)
  return {
    province: text(component.province),
    city,
    county: text(component.district),
    town: text(component.township),
    village: neighborhood,
    country: '中国',
  }
}

export function composePlace(levels: AdminLevels, latitude: number, longitude: number): Place {
  const copy: AdminLevels = { ...levels }
  reclassifyCity(copy)
  let township = first(copy.town, copy.suburb)
  let county = first(copy.county, copy.district)
  if (township && classifyAdminName(township) === 'county') {
    if (!county) county = township
    township = copy.town && classifyAdminName(copy.town) !== 'county' ? copy.town : undefined
  }
  const village = first(copy.village, copy.hamlet, copy.neighbourhood)
  const city = copy.city
  const province = copy.province
  let name = ''
  let precision: PlacePrecision = 'coordinate'
  if (village) {
    name = village
    precision = 'village'
  } else if (township) {
    name = township
    precision = 'township'
  } else if (county) {
    name = county
    precision = 'county'
  } else if (city) {
    name = city
    precision = 'city'
  } else if (province) {
    name = province
    precision = 'city'
  }
  const chain = dedupe([province, city, county, township].filter((part): part is string => Boolean(part)))
  const admin = chain.join(' · ')
  const country = normalizeCountry(copy.country)
  if (!name) {
    return { name: coordinateLabel(latitude, longitude), country, latitude, longitude, precision: 'coordinate' }
  }
  return {
    name,
    admin: admin && admin !== name ? admin : undefined,
    country,
    latitude,
    longitude,
    precision,
  }
}

export function mergeSelectedPlace(picked: Place, resolved: Place): Place {
  const keepName = Boolean(picked.name) && picked.precision !== 'coordinate' && picked.name !== '当前位置' && picked.name !== '地图选点'
  return {
    name: keepName ? picked.name : resolved.name,
    admin: richerAdmin(picked.admin, resolved.admin),
    country: picked.country || resolved.country,
    latitude: picked.latitude,
    longitude: picked.longitude,
    precision: keepName ? (picked.precision ?? resolved.precision) : resolved.precision,
  }
}

function richerAdmin(current?: string, next?: string): string | undefined {
  const currentParts = current?.split('·').length ?? 0
  const nextParts = next?.split('·').length ?? 0
  if (nextParts > currentParts) return next
  if (currentParts > nextParts) return current
  if ((next?.length ?? 0) > (current?.length ?? 0)) return next
  return current || next
}

export interface OpenMeteoPlaceInput {
  name?: string
  country?: string
  admin1?: string
  admin2?: string
  admin3?: string
  admin4?: string
  feature_code?: string
  latitude: number
  longitude: number
}

export function placeFromOpenMeteo(item: OpenMeteoPlaceInput): Place {
  const name = item.name?.trim() ?? ''
  const composed = composePlace(
    {
      province: item.admin1,
      city: item.admin2,
      county: item.admin3,
      town: item.admin4,
      country: item.country,
    },
    item.latitude,
    item.longitude,
  )
  const listed = [item.admin1, item.admin2, item.admin3, item.admin4].filter(Boolean)
  if (!name || listed.includes(name)) return composed
  const kind = classifyAdminName(name)
  const feature = item.feature_code ?? ''
  let precision: PlacePrecision = 'village'
  if (kind === 'township' || kind === 'county' || kind === 'city') precision = kind
  else if (/^(PPLC|PPLA|PPLA2|ADM1|ADM2)/.test(feature)) precision = 'city'
  return {
    name,
    admin: composed.admin,
    country: composed.country,
    latitude: item.latitude,
    longitude: item.longitude,
    precision,
  }
}

export function placesFromNominatimResults(payload: unknown): Place[] {
  if (!Array.isArray(payload)) return []
  const places: Place[] = []
  for (const row of payload) {
    const item = asRecord(row)
    const latitude = Number(item.lat)
    const longitude = Number(item.lon)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue
    const levels = levelsFromNominatim(item.address, typeof item.display_name === 'string' ? item.display_name : '')
    let place = composePlace(levels, latitude, longitude)
    const label = text(item.name)
    const addressType = text(item.addresstype) || text(item.type)
    if (label && addressType === 'village' && place.precision !== 'village') {
      place = { ...place, name: label, precision: 'village' }
    }
    if (place.precision === 'coordinate' && label) {
      place = { ...place, name: label, precision: 'city' }
    }
    places.push(place)
  }
  return places
}
