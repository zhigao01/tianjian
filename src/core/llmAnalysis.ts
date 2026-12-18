export interface LlmSettings {
  baseUrl: string
  apiKey: string
  model: string
}

export const emptyLlm = (): LlmSettings => ({ baseUrl: '', apiKey: '', model: '' })

export function llmConfigured(settings: LlmSettings): boolean {
  return Boolean(settings.baseUrl.trim() && settings.apiKey.trim() && settings.model.trim())
}

export function llmEndpoint(baseUrl: string): string {
  const root = baseUrl.trim().replace(/\/$/, '')
  if (root.endsWith('/chat/completions')) return root
  return `${root}/chat/completions`
}

export const LLM_TIMEOUT_MS = 20_000

/** OpenAI-compatible content is either a string or an array of text parts. */
export function llmMessageText(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (typeof part === 'string') return part
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') return part.text
      return ''
    })
    .join('')
    .trim()
}

export async function requestDeepAnalysis(settings: LlmSettings, system: string, user: string, signal?: AbortSignal): Promise<string> {
  const timeout = AbortSignal.timeout(LLM_TIMEOUT_MS)
  const response = await fetch(llmEndpoint(settings.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: settings.model.trim(),
      temperature: 0.4,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) throw new Error(`深度分析接口返回 ${response.status}`)
  let payload: { choices?: Array<{ message?: { content?: unknown } }> }
  try {
    payload = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> }
  } catch {
    throw new Error('深度分析没有返回可读的内容')
  }
  const text = llmMessageText(payload.choices?.[0]?.message?.content)
  if (!text) throw new Error('深度分析没有返回正文')
  return text
}
