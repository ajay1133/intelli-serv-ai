import type { Provider } from '@prisma/client'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export type ProviderChatResult = {
  provider: Provider
  text: string
  tokensIn: number
  tokensOut: number
  latencyMs: number
}

export type ProviderChatError = {
  provider: Provider
  code: string
  message: string
  httpStatus?: number
  retryAfterMs?: number
  transient: boolean
}
