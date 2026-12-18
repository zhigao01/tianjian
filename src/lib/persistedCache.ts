/** A persisted react-query blob is a plain object. Anything else, including a broken string, is ignored. */
export function readPersistedQueryCache(raw: string | null): unknown {
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed
  } catch {
    return undefined
  }
}
