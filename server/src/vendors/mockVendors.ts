import { chance, randomIntInclusive } from '../lib/random.js'
import { sleep } from '../lib/sleep.js'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

const ALWAYS_SUCCEED =
  process.env.MOCK_VENDORS_ALWAYS_SUCCESS === '1' ||
  process.env.NODE_ENV === 'test' ||
  process.env.VITEST === 'true'

function estimateTokens(text: string): number {
  // Simple heuristic: ~4 chars/token, minimum 1 token if non-empty
  const trimmed = text.trim()
  if (!trimmed) return 0
  return Math.max(1, Math.ceil(trimmed.length / 4))
}

function buildReplyFromLastUserMessage(messages: ChatMessage[]): string {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const prompt = lastUser?.content?.trim() || 'Hello'
  return `Mock reply: ${prompt}`
}

export async function mockVendorAChat(params: {
  systemPrompt?: string
  messages: ChatMessage[]
}): Promise<{
  outputText: string
  tokensIn: number
  tokensOut: number
  latencyMs: number
}> {
  const slow = ALWAYS_SUCCEED ? false : chance(0.2)
  const latencyMs = ALWAYS_SUCCEED
    ? randomIntInclusive(10, 30)
    : slow
      ? randomIntInclusive(2000, 4000)
      : randomIntInclusive(50, 250)

  await sleep(latencyMs)

  // ~10% 500s
  if (!ALWAYS_SUCCEED && chance(0.1)) {
    const err = new Error('VendorA internal error')
    ;(err as any).httpStatus = 500
    throw err
  }

  const systemTokens = estimateTokens(params.systemPrompt ?? '')
  const inputTokens =
    systemTokens + params.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0)

  const outputText = buildReplyFromLastUserMessage(params.messages)
  const tokensOut = estimateTokens(outputText) + randomIntInclusive(1, 12)

  return {
    outputText,
    tokensIn: inputTokens,
    tokensOut,
    latencyMs,
  }
}

export async function mockVendorBChat(params: {
  systemPrompt?: string
  messages: ChatMessage[]
}): Promise<{
  choices: Array<{ message: { content: string } }>
  usage: { input_tokens: number; output_tokens: number }
  latencyMs: number
}> {
  const slow = ALWAYS_SUCCEED ? false : chance(0.15)
  const latencyMs = ALWAYS_SUCCEED
    ? randomIntInclusive(10, 30)
    : slow
      ? randomIntInclusive(1500, 3500)
      : randomIntInclusive(40, 220)

  await sleep(latencyMs)

  // 429 with retryAfterMs sometimes
  if (!ALWAYS_SUCCEED && chance(0.15)) {
    const err = new Error('VendorB rate limited')
    ;(err as any).httpStatus = 429
    ;(err as any).retryAfterMs = randomIntInclusive(200, 1200)
    throw err
  }

  const systemTokens = estimateTokens(params.systemPrompt ?? '')
  const inputTokens =
    systemTokens + params.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0)

  const content = buildReplyFromLastUserMessage(params.messages)
  const outputTokens = estimateTokens(content) + randomIntInclusive(1, 20)

  return {
    choices: [{ message: { content } }],
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
    },
    latencyMs,
  }
}
