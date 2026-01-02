export function newIdempotencyKey(): string {
  // good-enough unique key without adding deps
  return `idem_${Date.now()}_${Math.random().toString(16).slice(2)}`
}
