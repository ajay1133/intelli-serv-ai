import { apiFetch } from './client'

export type V2ConsumerAgent = {
  id: string
  name: string
  agentType: 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  subscriptionKeys: Array<{
    priority: number
    subscription: {
      id: string
      apiKey: string
      status: 'ACTIVE' | 'DISABLED'
      validTill: string
      vendor: {
        id: string
        name: string
        provider: string
        status: 'ACTIVE' | 'DISABLED'
      }
    }
  }>
}

export type V2ConsumerListAgentsResponse = {
  agents: V2ConsumerAgent[]
}

export type V2ConsumerEnqueueRequestResponse = {
  requestId: string
  status: string
}

export type V2UploadsPresignResponse = {
  bucket: string
  key: string
  method: 'PUT'
  url: string
  expiresInSeconds: number
  requiredHeaders: Record<string, string>
}

export type V2ConsumerRequestResult = {
  responseText: string | null
  tokensUsed: number
  incurredCost: string
  incurredCostUnit: 'USD' | 'EUR'
}

export type V2ConsumerGetRequestResponse = {
  requestId: string
  status: string
  result: V2ConsumerRequestResult | null
}

export type V2ConsumerUsageHistoryItem = {
  id: string
  createdAt: string
  status: string
  tenantId: string
  vendorId: string
  agentId: string
  agent: { id: string; name: string; agentType: V2ConsumerAgent['agentType'] } | null
  vendor: { id: string; name: string; provider: string } | null
  dataType: 'TEXT' | 'AUDIO'
  prompt: string | null
  responseText: string | null
  vendorHttpStatus?: number | null
  latencyMs?: number | null
  errorCode?: string | null
  errorMessage?: string | null
  tokensUsed: number
  incurredCost: string
  incurredCostUnit: 'USD' | 'EUR'
  audio: null | { s3Key: string | null; playbackUrl: string | null }
}

export type V2ConsumerListUsageHistoryResponse = {
  items: V2ConsumerUsageHistoryItem[]
  nextCursor: string | null
}

export async function v2ConsumerListAgents(params: {
  tenantApiKey: string
  consumerApiKey: string
}): Promise<V2ConsumerListAgentsResponse> {
  return apiFetch<V2ConsumerListAgentsResponse>('/v2/consumer/agents', {
    headers: {
      'x-tenant-api-key': params.tenantApiKey,
      'x-consumer-api-key': params.consumerApiKey,
    },
  })
}

export async function v2ConsumerEnqueueRequest(params: {
  tenantApiKey: string
  consumerApiKey: string
  agentId: string
  prompt: string
  dataType?: 'TEXT' | 'AUDIO'
  audioS3Key?: string
}): Promise<V2ConsumerEnqueueRequestResponse> {
  const dataType = params.dataType ?? 'TEXT'

  return apiFetch<V2ConsumerEnqueueRequestResponse>('/v2/consumer/requests', {
    method: 'POST',
    headers: {
      'x-tenant-api-key': params.tenantApiKey,
      'x-consumer-api-key': params.consumerApiKey,
    },
    body: {
      agentId: params.agentId,
      prompt: params.prompt,
      dataType,
      audioS3Key: dataType === 'AUDIO' ? params.audioS3Key : undefined,
    },
  })
}

export async function v2UploadsPresign(params: {
  tenantApiKey: string
  contentType: string
  filename?: string
}): Promise<V2UploadsPresignResponse> {
  return apiFetch<V2UploadsPresignResponse>('/v2/uploads/presign', {
    method: 'POST',
    headers: {
      'x-tenant-api-key': params.tenantApiKey,
    },
    body: {
      contentType: params.contentType,
      filename: params.filename,
    },
  })
}

export async function v2ConsumerGetRequest(params: {
  consumerApiKey: string
  requestId: string
}): Promise<V2ConsumerGetRequestResponse> {
  return apiFetch<V2ConsumerGetRequestResponse>(`/v2/consumer/requests/${encodeURIComponent(params.requestId)}`, {
    headers: {
      'x-consumer-api-key': params.consumerApiKey,
    },
  })
}

export async function v2ConsumerListUsageHistory(params: {
  consumerApiKey: string
  limit?: number
  cursor?: string
  from?: string
  to?: string
  agentIds?: string[]
}): Promise<V2ConsumerListUsageHistoryResponse> {
  const qs = new URLSearchParams()
  if (params.limit != null) qs.set('limit', String(params.limit))
  if (params.cursor) qs.set('cursor', params.cursor)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.agentIds?.length) qs.set('agentIds', params.agentIds.join(','))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''

  return apiFetch<V2ConsumerListUsageHistoryResponse>(`/v2/consumer/usage${suffix}`, {
    headers: { 'x-consumer-api-key': params.consumerApiKey },
  })
}
