import type { Provider } from '@prisma/client'
import { mockVendorBChat } from '../vendors/mockVendors.js'
import type { ChatMessage, ProviderChatError, ProviderChatResult } from './types.js'

export async function vendorBChat(args: {
  systemPrompt?: string
  messages: ChatMessage[]
}): Promise<ProviderChatResult> {
  try {
    const res = await mockVendorBChat({ systemPrompt: args.systemPrompt, messages: args.messages })
    return {
      provider: 'vendorB' as Provider,
      text: res.choices?.[0]?.message?.content ?? '',
      tokensIn: res.usage.input_tokens,
      tokensOut: res.usage.output_tokens,
      latencyMs: res.latencyMs,
    }
  } catch (err: any) {
    const httpStatus = Number(err?.httpStatus)
    const retryAfterMs = Number(err?.retryAfterMs)

    const e: ProviderChatError = {
      provider: 'vendorB' as Provider,
      code: httpStatus === 429 ? 'VENDOR_B_429' : 'VENDOR_B_ERROR',
      message: 'VendorB failed',
      httpStatus: Number.isFinite(httpStatus) ? httpStatus : undefined,
      retryAfterMs: Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
      transient: httpStatus === 429,
    }

    throw e
  }
}
