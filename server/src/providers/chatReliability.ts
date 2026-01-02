import type { Provider } from '@prisma/client'
import { jitter } from '../lib/random.js'
import { sleep } from '../lib/sleep.js'
import { withTimeout, TimeoutError } from '../lib/timeout.js'
import type { ProviderChatError, ProviderChatResult } from './types.js'
import { vendorAChat } from './vendorAAdapter.js'
import { vendorBChat } from './vendorBAdapter.js'

function isProviderChatError(err: unknown): err is ProviderChatError {
  return typeof err === 'object' && !!err && 'provider' in err && 'code' in err
}

export async function chatWithProvider(args: {
  provider: Provider
  systemPrompt?: string
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  timeoutMs: number
  maxRetries: number
  initialBackoffMs: number
}): Promise<{ result?: ProviderChatResult; error?: ProviderChatError; attempts: number }> {
  const call = async () => {
    if (args.provider === 'vendorA') return vendorAChat(args)
    return vendorBChat(args)
  }

  let attempt = 0
  let lastError: ProviderChatError | undefined

  while (attempt <= args.maxRetries) {
    attempt += 1

    try {
      const result = await withTimeout(call(), args.timeoutMs)
      return { result, attempts: attempt }
    } catch (err: any) {
      if (err instanceof TimeoutError) {
        lastError = {
          provider: args.provider,
          code: 'TIMEOUT',
          message: 'Provider call timed out',
          transient: true,
        }
      } else if (isProviderChatError(err)) {
        lastError = err
      } else {
        lastError = {
          provider: args.provider,
          code: 'UNKNOWN',
          message: 'Provider call failed',
          transient: false,
        }
      }

      const canRetry = lastError.transient && attempt <= args.maxRetries
      if (!canRetry) {
        return { error: lastError, attempts: attempt }
      }

      const base = args.initialBackoffMs * Math.pow(2, attempt - 1)
      const backoffMs = jitter(base, 0.3)
      const delayMs =
        typeof lastError.retryAfterMs === 'number' && lastError.retryAfterMs > 0
          ? Math.max(backoffMs, lastError.retryAfterMs)
          : backoffMs

      await sleep(delayMs)
    }
  }

  return { error: lastError, attempts: attempt }
}

export async function chatWithFallback(args: {
  primary: Provider
  fallback?: Provider | null
  systemPrompt?: string
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  vendorTimeoutMs: Record<Provider, number>
  maxRetries: number
  initialBackoffMs: number
}): Promise<{
  result: ProviderChatResult
  usedFallback: boolean
  primaryAttempts: number
  fallbackAttempts?: number
  primaryError?: ProviderChatError
}> {
  const primary = await chatWithProvider({
    provider: args.primary,
    systemPrompt: args.systemPrompt,
    messages: args.messages,
    timeoutMs: args.vendorTimeoutMs[args.primary],
    maxRetries: args.maxRetries,
    initialBackoffMs: args.initialBackoffMs,
  })

  if (primary.result) {
    return { result: primary.result, usedFallback: false, primaryAttempts: primary.attempts }
  }

  const fallback = args.fallback
  if (!fallback) {
    throw primary.error ?? {
      provider: args.primary,
      code: 'PRIMARY_FAILED',
      message: 'Primary provider failed',
      transient: false,
    }
  }

  const fb = await chatWithProvider({
    provider: fallback,
    systemPrompt: args.systemPrompt,
    messages: args.messages,
    timeoutMs: args.vendorTimeoutMs[fallback],
    maxRetries: args.maxRetries,
    initialBackoffMs: args.initialBackoffMs,
  })

  if (!fb.result) {
    throw fb.error ?? {
      provider: fallback,
      code: 'FALLBACK_FAILED',
      message: 'Fallback provider failed',
      transient: false,
    }
  }

  return {
    result: fb.result,
    usedFallback: true,
    primaryAttempts: primary.attempts,
    fallbackAttempts: fb.attempts,
    primaryError: primary.error,
  }
}
