export class TimeoutError extends Error {
  constructor(message = 'Timed out') {
    super(message)
    this.name = 'TimeoutError'
  }
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    // if promise respects abort signal it can use controller.signal; we still race for generic promises
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        controller.signal.addEventListener('abort', () => reject(new TimeoutError()), { once: true })
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}
