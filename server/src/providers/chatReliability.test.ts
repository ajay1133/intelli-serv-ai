import { describe, expect, it } from 'vitest'
import { chatWithProvider } from './chatReliability.js'

describe('chatWithProvider', () => {
  it('returns a result or a structured error', async () => {
    const res = await chatWithProvider({
      provider: 'vendorA',
      systemPrompt: 'test',
      messages: [{ role: 'user', content: 'hello' }],
      timeoutMs: 5000,
      maxRetries: 0,
      initialBackoffMs: 10,
    })

    expect(res.attempts).toBeGreaterThan(0)
    expect(!!res.result || !!res.error).toBe(true)
  })
})
