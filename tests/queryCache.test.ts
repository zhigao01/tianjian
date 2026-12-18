import { describe, expect, it } from 'vitest'
import { readPersistedQueryCache } from '../src/lib/persistedCache'

describe('forecast cache', () => {
  it('ignores a corrupt or empty persisted query cache', () => {
    expect(readPersistedQueryCache(null)).toBeUndefined()
    expect(readPersistedQueryCache('')).toBeUndefined()
    expect(readPersistedQueryCache('{')).toBeUndefined()
    expect(readPersistedQueryCache('null')).toBeUndefined()
    expect(readPersistedQueryCache('[]')).toBeUndefined()
    expect(readPersistedQueryCache('{"clientState":{}}')).toEqual({ clientState: {} })
  })
})
