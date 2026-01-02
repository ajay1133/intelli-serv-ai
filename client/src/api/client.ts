function getDefaultBaseUrl(): string {
  // On some Windows setups, `localhost` can resolve to IPv6 (::1) first.
  // Docker Desktop port forwarding may not always serve IPv6 loopback, causing timeouts.
  // Prefer IPv4 loopback when the app is accessed via `localhost`.
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1'
  const safeHost = hostname === 'localhost' ? '127.0.0.1' : hostname
  return `http://${safeHost}:8080`
}

export function getApiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL || getDefaultBaseUrl()
}

export type ApiError = {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}

export async function apiFetch<T>(path: string, opts: {
  apiKey?: string
  method?: string
  body?: unknown
  headers?: Record<string, string>
} = {}): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers ?? {}),
  }

  if (opts.apiKey) headers['x-api-key'] = opts.apiKey

  const res = await fetch(url, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })

  const text = await res.text()
  const json = text ? (JSON.parse(text) as unknown) : undefined

  if (!res.ok) {
    const err = (json as ApiError | undefined)?.error
    throw new Error(err ? `${err.code}: ${err.message}` : `HTTP ${res.status}`)
  }

  return json as T
}
