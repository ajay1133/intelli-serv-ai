export function randomIntInclusive(min: number, max: number): number {
  const low = Math.ceil(min)
  const high = Math.floor(max)
  return Math.floor(Math.random() * (high - low + 1)) + low
}

export function chance(probability01: number): boolean {
  return Math.random() < probability01
}

export function jitter(ms: number, ratio = 0.2): number {
  const delta = ms * ratio
  const offset = (Math.random() * 2 - 1) * delta
  return Math.max(0, Math.round(ms + offset))
}
