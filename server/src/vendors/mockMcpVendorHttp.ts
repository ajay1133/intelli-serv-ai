import type { Provider } from '@prisma/client'
import { chance, randomIntInclusive } from '../lib/random.js'
import { sleep } from '../lib/sleep.js'

const ALWAYS_SUCCEED =
  process.env.MOCK_MCP_ALWAYS_SUCCESS === '1' ||
  process.env.NODE_ENV === 'test' ||
  process.env.VITEST === 'true'

export type McpAgentType = 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'

function estimateTokens(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return Math.max(1, Math.ceil(trimmed.length / 4))
}

export async function mockMcpInfer(params: {
  provider: Provider
  agentType: McpAgentType
  prompt: string
}): Promise<
  | {
      ok: true
      responseText: string
      tokensIn: number
      tokensOut: number
      tokensUsed: number
      latencyMs: number
      mode: 'chat' | 'voice' | 'chat+voice'
    }
  | {
      ok: false
      httpStatus: number
      errorCode: string
      errorMessage: string
      retryAfterMs?: number
      latencyMs: number
    }
> {
  const slow = ALWAYS_SUCCEED ? false : chance(0.2)
  const latencyMs = ALWAYS_SUCCEED
    ? randomIntInclusive(10, 30)
    : slow
      ? randomIntInclusive(1500, 3500)
      : randomIntInclusive(40, 250)

  await sleep(latencyMs)

  // 20% error responses overall.
  if (!ALWAYS_SUCCEED && chance(0.2)) {
    const isRateLimit = chance(0.35)
    if (isRateLimit) {
      return {
        ok: false,
        httpStatus: 429,
        errorCode: 'RATE_LIMITED',
        errorMessage: 'Mock MCP vendor rate limited',
        retryAfterMs: randomIntInclusive(200, 1200),
        latencyMs,
      }
    }

    return {
      ok: false,
      httpStatus: 500,
      errorCode: 'VENDOR_ERROR',
      errorMessage: 'Mock MCP vendor internal error',
      latencyMs,
    }
  }

  const tokensIn = estimateTokens(params.prompt)

  const prefix =
    params.agentType === 'VOICEBOT'
      ? 'Mock voice reply'
      : params.agentType === 'CHAT_VOICE_BOT'
        ? 'Mock chat+voice reply'
        : 'Mock chat reply'

  const responseText = `${prefix}: ${params.prompt.trim() || 'Hello'}`
  const tokensOut = estimateTokens(responseText) + randomIntInclusive(1, 12)
  const tokensUsed = Math.max(0, tokensIn) + Math.max(0, tokensOut)

  const mode =
    params.agentType === 'VOICEBOT' ? 'voice' : params.agentType === 'CHAT_VOICE_BOT' ? 'chat+voice' : 'chat'

  return {
    ok: true,
    responseText,
    tokensIn,
    tokensOut,
    tokensUsed,
    latencyMs,
    mode,
  }
}
