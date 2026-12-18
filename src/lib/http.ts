export class HttpError extends Error {
  status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.name = 'HttpError'
    this.status = status
  }
}

function mergeSignals(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  if (!signal) return timeout
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout])
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort)
  timeout.addEventListener('abort', abort)
  return controller.signal
}

/** Browser GET with no custom headers, so keyless APIs avoid a CORS preflight. */
export async function getJson<T>(url: string, signal?: AbortSignal, timeoutMs = 15_000): Promise<T> {
  const response = await fetch(url, { method: 'GET', signal: mergeSignals(signal, timeoutMs) })
  if (!response.ok) throw new HttpError(response.status)
  return (await response.json()) as T
}

export function isAuthOrRateLimit(error: unknown): boolean {
  return error instanceof HttpError && (error.status === 401 || error.status === 403 || error.status === 429)
}
