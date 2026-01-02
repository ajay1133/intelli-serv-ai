import type { Provider } from '@prisma/client'

export const PRICING_USD_PER_1K_TOKENS: Record<Provider, number> = {
  vendorA: 0.002,
  vendorB: 0.003,
}

export function computeCostUsd(provider: Provider, tokensIn: number, tokensOut: number): number {
  const total = Math.max(0, tokensIn) + Math.max(0, tokensOut)
  return (total / 1000) * PRICING_USD_PER_1K_TOKENS[provider]
}
