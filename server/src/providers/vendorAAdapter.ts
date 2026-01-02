import type { Provider } from '@prisma/client'
import { mockVendorAChat } from '../vendors/mockVendors.js'
import type { ChatMessage, ProviderChatError, ProviderChatResult } from './types.js'

export async function vendorAChat(args: {
  systemPrompt?: string
  messages: ChatMessage[]
}): Promise<ProviderChatResult> {
  try {
    const res = await mockVendorAChat({ systemPrompt: args.systemPrompt, messages: args.messages })
    return {
      provider: 'vendorA' as Provider,
      text: res.outputText,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      latencyMs: res.latencyMs,
    }
  } catch (err: any) {
    const httpStatus = Number(err?.httpStatus)
    const e: ProviderChatError = {
      provider: 'vendorA' as Provider,
      code: httpStatus === 500 ? 'VENDOR_A_500' : 'VENDOR_A_ERROR',
      message: 'VendorA failed',
      httpStatus: Number.isFinite(httpStatus) ? httpStatus : undefined,
      transient: httpStatus === 500,
    }
    throw e
  }
}
