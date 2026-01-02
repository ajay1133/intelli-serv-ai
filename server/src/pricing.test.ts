import { describe, expect, it } from 'vitest'
import { computeCostUsd, PRICING_USD_PER_1K_TOKENS } from './pricing.js'

describe('pricing', () => {
  it('computes USD cost based on total tokens', () => {
    const cost = computeCostUsd('vendorA', 500, 500)
    expect(cost).toBeCloseTo(PRICING_USD_PER_1K_TOKENS.vendorA, 10)
  })
})
