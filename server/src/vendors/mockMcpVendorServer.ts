import type { Provider } from '@prisma/client'

type McpInferOk = {
  ok: true
  response: { text: string; mode: string }
  usage: { tokensIn: number; tokensOut: number; tokensUsed: number }
  latencyMs: number
}

type McpInferErr = {
  ok: false
  error: { code: string; message: string; retryAfterMs: number | null }
  latencyMs: number
}

export async function callMockMcpVendorServer(params: {
  provider: Provider
  tenantApiKey: string
  consumerApiKey: string
  agentId?: string
  systemPrompt: string
  prompt: string
  agentType?: 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'
  dataType?: 'TEXT' | 'AUDIO'
  audioS3Key?: string
  requestId?: string
}): Promise<{ responseText: string; tokensIn: number; tokensOut: number; latencyMs: number; tokensUsed: number }> {
  // The keys are required by the mock MCP vendor contract.
  // systemPrompt is ignored by the mock endpoint today (kept for interface parity).
  void params.systemPrompt

  const baseUrl = (process.env.MOCK_MCP_VENDOR_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '')
  const url = `${baseUrl}/mock/mcp/vendors/${params.provider}/infer`

  const body = {
    agentId: params.agentId,
    agentType: params.agentType ?? 'CHATBOT',
    prompt: params.prompt,
    dataType: params.dataType ?? 'TEXT',
    audioS3Key: params.audioS3Key,
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-tenant-api-key': params.tenantApiKey,
      'x-consumer-api-key': params.consumerApiKey,
      ...(params.requestId ? { 'x-request-id': params.requestId } : {}),
    },
    body: JSON.stringify(body),
  })

  const json = (await resp.json()) as McpInferOk | McpInferErr

  if (!resp.ok || !json || (json as any).ok === false) {
    const errObj = json as McpInferErr
    const err = new Error(errObj?.error?.message ?? `Mock MCP HTTP error (${resp.status})`)
    ;(err as any).httpStatus = resp.status
    ;(err as any).retryAfterMs = errObj?.error?.retryAfterMs ?? null
    ;(err as any).errorCode = errObj?.error?.code ?? 'MCP_ERROR'
    throw err
  }

  const ok = json as McpInferOk
  return {
    responseText: ok.response.text,
    tokensIn: ok.usage.tokensIn,
    tokensOut: ok.usage.tokensOut,
    tokensUsed: ok.usage.tokensUsed,
    latencyMs: ok.latencyMs,
  }
}
