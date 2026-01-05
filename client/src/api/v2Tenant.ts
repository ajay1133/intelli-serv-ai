import { apiFetch } from './client'

export type V2TenantSubscription = {
  id: string
  apiKey: string
  vendorId: string
  tenantId: string
  status: 'ACTIVE' | 'DISABLED'
  validTill: string
  tokensGranted: number
  tokensRemaining: number
  plan: {
    id: string
    vendorId: string
    validityAmount: number
    validityUnit: 'DAY' | 'MONTH' | 'YEAR'
    tokens: number
    cost: string
    costUnit: 'USD' | 'EUR'
    status: 'ACTIVE' | 'DISABLED'
    lastUpdatedAt: string
    createdAt: string
  }
  vendor: {
    id: string
    name: string
    provider: string
    status: 'ACTIVE' | 'DISABLED'
  }
}

export type V2TenantListSubscriptionsResponse = {
  subscriptions: V2TenantSubscription[]
}

export type V2TenantConsumer = {
  id: string
  name: string
  email: string | null
  apiKey: string
  status: 'ACTIVE' | 'DISABLED'
  createdAt?: string
  tokensGranted: number
  tokensRemaining: number
  validTill: string
  subscriptionStatus: 'ACTIVE' | 'DISABLED'
}

export type V2TenantAgent = {
  id: string
  name: string
  agentType: 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  systemPrompt: string
}

export type V2TenantBilling = {
  range: { from: string; to: string }
  totals: {
    requests: number
    tokensUsed: number
    incurredCost: string
    incurredCostUnit: 'USD' | 'EUR'
    subscriptionCharges?: Array<{ billedUnit: 'USD' | 'EUR'; subscriptions: number; costBilled: string }>
    usageByUnit?: Array<{ incurredCostUnit: 'USD' | 'EUR'; requests: number; tokensUsed: number; incurredCost: string }>
  }
  byDay: Array<{
    day: string
    requests: number
    tokensUsed: number
    incurredCost: string
    incurredCostUnit: 'USD' | 'EUR'
  }>
  byAgent: Array<{
    agentId: string
    agentName: string | null
    requests: number
    tokensUsed: number
    incurredCost: string
    incurredCostUnit: 'USD' | 'EUR'
  }>
}

export type V2TenantBillingOptions = {
  vendors: Array<{ id: string; name: string; provider: string; status: 'ACTIVE' | 'DISABLED' }>
  agents: Array<{ id: string; name: string; agentType: V2TenantAgent['agentType']; status: 'ACTIVE' | 'DISABLED' }>
  consumers: Array<{ id: string; name: string; email: string | null; status: 'ACTIVE' | 'DISABLED' }>
}

export type V2TenantOverview = {
  counts: {
    vendors: number
    agents: number
    consumers: number
    transactions: number
  }
}

export type V2TenantUsageHistoryItem = {
  id: string
  createdAt: string
  status: string
  agent: { id: string; name: string; agentType: V2TenantAgent['agentType'] } | null
  vendor: { id: string; name: string; provider: string } | null
  consumer: { id: string; name: string; email: string | null } | null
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

export type V2TenantListUsageHistoryResponse = {
  items: V2TenantUsageHistoryItem[]
  nextCursor: string | null
}

export async function v2TenantGetSubscription(params: {
  accessToken: string
  tenantApiKey: string
}): Promise<{ subscription: V2TenantSubscription }> {
  return apiFetch<{ subscription: V2TenantSubscription }>('/v2/tenant/subscription', {
    headers: { authorization: `Bearer ${params.accessToken}`, 'x-tenant-api-key': params.tenantApiKey },
  })
}

export async function v2TenantListSubscriptions(params: { accessToken: string }): Promise<V2TenantListSubscriptionsResponse> {
  return apiFetch<V2TenantListSubscriptionsResponse>('/v2/tenant/subscriptions', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantListConsumers(params: { accessToken: string }): Promise<{ consumers: V2TenantConsumer[] }> {
  return apiFetch<{ consumers: V2TenantConsumer[] }>('/v2/tenant/consumers', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantListAgents(params: {
  accessToken: string
}): Promise<{ agents: V2TenantAgent[] }> {
  return apiFetch<{ agents: V2TenantAgent[] }>('/v2/tenant/agents', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantCreateAgent(params: {
  accessToken: string
  name: string
  agentType: V2TenantAgent['agentType']
  systemPrompt: string
  subscriptionApiKeys?: string[]
}): Promise<{ agent: V2TenantAgent }> {
  return apiFetch<{ agent: V2TenantAgent }>('/v2/tenant/agents', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      name: params.name,
      agentType: params.agentType,
      systemPrompt: params.systemPrompt,
      subscriptionApiKeys: params.subscriptionApiKeys,
    },
  })
}

export async function v2TenantCreateConsumer(params: {
  accessToken: string
  name: string
  email: string
  tokensGranted?: number
}): Promise<{ consumer: { apiKey: string }; tenantConsumerSubscription: any }> {
  return apiFetch<{ consumer: { apiKey: string }; tenantConsumerSubscription: any }>('/v2/tenant/consumers', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      name: params.name,
      email: params.email,
      tokensGranted: params.tokensGranted,
    },
  })
}

export async function v2TenantUpdateAgent(params: {
  accessToken: string
  agentId: string
  name?: string
  agentType?: V2TenantAgent['agentType']
  systemPrompt?: string
  subscriptionApiKeys?: string[]
}): Promise<{ agent: V2TenantAgent }> {
  return apiFetch<{ agent: V2TenantAgent }>(`/v2/tenant/agents/${encodeURIComponent(params.agentId)}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      ...(params.name != null ? { name: params.name } : {}),
      ...(params.agentType != null ? { agentType: params.agentType } : {}),
      ...(params.systemPrompt != null ? { systemPrompt: params.systemPrompt } : {}),
      ...(params.subscriptionApiKeys != null ? { subscriptionApiKeys: params.subscriptionApiKeys } : {}),
    },
  })
}

export async function v2TenantUpdateConsumer(params: {
  accessToken: string
  consumerId: string
  name?: string
  email?: string
  tokensGranted?: number
}): Promise<{ consumer: V2TenantConsumer }> {
  return apiFetch<{ consumer: V2TenantConsumer }>(`/v2/tenant/consumers/${encodeURIComponent(params.consumerId)}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      ...(params.name != null ? { name: params.name } : {}),
      ...(params.email != null ? { email: params.email } : {}),
      ...(params.tokensGranted != null ? { tokensGranted: params.tokensGranted } : {}),
    },
  })
}

export async function v2TenantGetBilling(params: {
  accessToken: string
  tenantApiKey?: string
  from?: string
  to?: string
  vendorIds?: string[]
  agentIds?: string[]
  consumerIds?: string[]
}): Promise<V2TenantBilling> {
  const qs = new URLSearchParams()
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.vendorIds?.length) qs.set('vendorIds', params.vendorIds.join(','))
  if (params.agentIds?.length) qs.set('agentIds', params.agentIds.join(','))
  if (params.consumerIds?.length) qs.set('consumerIds', params.consumerIds.join(','))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''

  const headers: Record<string, string> = { authorization: `Bearer ${params.accessToken}` }
  if (params.tenantApiKey) headers['x-tenant-api-key'] = params.tenantApiKey

  return apiFetch<V2TenantBilling>(`/v2/tenant/billing${suffix}`, { headers })
}

export async function v2TenantGetBillingOptions(params: {
  accessToken: string
  tenantApiKey?: string
}): Promise<V2TenantBillingOptions> {
  const headers: Record<string, string> = { authorization: `Bearer ${params.accessToken}` }
  if (params.tenantApiKey) headers['x-tenant-api-key'] = params.tenantApiKey

  return apiFetch<V2TenantBillingOptions>('/v2/tenant/billing/options', { headers })
}

export async function v2TenantOverview(params: { accessToken: string }): Promise<V2TenantOverview> {
  return apiFetch<V2TenantOverview>('/v2/tenant/overview', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantListUsageHistory(params: {
  accessToken: string
  limit?: number
  cursor?: string
  from?: string
  to?: string
  vendorIds?: string[]
  agentIds?: string[]
  consumerIds?: string[]
}): Promise<V2TenantListUsageHistoryResponse> {
  const qs = new URLSearchParams()
  if (params.limit != null) qs.set('limit', String(params.limit))
  if (params.cursor) qs.set('cursor', params.cursor)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.vendorIds?.length) qs.set('vendorIds', params.vendorIds.join(','))
  if (params.agentIds?.length) qs.set('agentIds', params.agentIds.join(','))
  if (params.consumerIds?.length) qs.set('consumerIds', params.consumerIds.join(','))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''

  return apiFetch<V2TenantListUsageHistoryResponse>(`/v2/tenant/usage${suffix}`, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantDeleteAgent(params: {
  accessToken: string
  agentId: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/tenant/agents/${encodeURIComponent(params.agentId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2TenantDeleteConsumer(params: {
  accessToken: string
  consumerId: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/tenant/consumers/${encodeURIComponent(params.consumerId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}
