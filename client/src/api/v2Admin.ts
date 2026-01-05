import { apiFetch } from './client'

export type V2AdminOverview = {
  counts: {
    tenants: number
    vendors: number
    consumers: number
    subscriptions: number
    agents: number
    transactions?: number
  }
}

export async function v2AdminOverview(params: { accessToken: string }): Promise<V2AdminOverview> {
  return apiFetch<V2AdminOverview>('/v2/admin/overview', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminTenant = {
  id: string
  name: string
  email: string
  accountType: 'INDIVIDUAL' | 'ORGANIZATION'
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
}

export async function v2AdminListTenants(params: {
  accessToken: string
  page: number
  pageSize: number
}): Promise<{ items: V2AdminTenant[]; total: number }> {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('pageSize', String(params.pageSize))
  const url = `/v2/admin/tenants?${qs.toString()}`

  return apiFetch<{ items: V2AdminTenant[]; total: number }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminVendor = {
  id: string
  name: string
  email: string
  provider: 'vendorA' | 'vendorB'
  totalTokens: number
  remainingTokens: number
  subscriptionCount?: number
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
}

export async function v2AdminListVendors(params: {
  accessToken: string
  page: number
  pageSize: number
}): Promise<{ items: V2AdminVendor[]; total: number }> {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('pageSize', String(params.pageSize))
  const url = `/v2/admin/vendors?${qs.toString()}`

  return apiFetch<{ items: V2AdminVendor[]; total: number }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminDeleteVendor(params: { accessToken: string; vendorId: string }): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/admin/vendors/${encodeURIComponent(params.vendorId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminConsumer = {
  id: string
  name: string
  email: string
  apiKey: string
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
}

export async function v2AdminListConsumers(params: {
  accessToken: string
  page: number
  pageSize: number
}): Promise<{ items: V2AdminConsumer[]; total: number }> {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('pageSize', String(params.pageSize))
  const url = `/v2/admin/consumers?${qs.toString()}`

  return apiFetch<{ items: V2AdminConsumer[]; total: number }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminDeleteTenant(params: { accessToken: string; tenantId: string }): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/admin/tenants/${encodeURIComponent(params.tenantId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminDeleteConsumer(params: { accessToken: string; consumerId: string }): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/admin/consumers/${encodeURIComponent(params.consumerId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminAgent = {
  id: string
  tenantId: string
  name: string
  agentType: 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
  tenant?: { id: string; name: string; email: string }
}

export async function v2AdminListAgents(params: {
  accessToken: string
  page: number
  pageSize: number
  tenantId?: string
}): Promise<{ items: V2AdminAgent[]; total: number }> {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('pageSize', String(params.pageSize))
  if (params.tenantId) qs.set('tenantId', params.tenantId)
  const url = `/v2/admin/agents?${qs.toString()}`

  return apiFetch<{ items: V2AdminAgent[]; total: number }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminDeleteAgent(params: { accessToken: string; agentId: string }): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/admin/agents/${encodeURIComponent(params.agentId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminVendorPlan = {
  id: string
  vendorId: string
  validityAmount: number
  validityUnit: 'DAY' | 'MONTH' | 'YEAR'
  tokens: number
  cost: string
  costUnit: 'USD' | 'EUR'
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  lastUpdatedAt: string
  vendor?: { id: string; name: string; provider: 'vendorA' | 'vendorB'; status: 'ACTIVE' | 'DISABLED' }
}

export async function v2AdminListVendorPlans(params: {
  accessToken: string
  page: number
  pageSize: number
  vendorId?: string
}): Promise<{ items: V2AdminVendorPlan[]; total: number }> {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('pageSize', String(params.pageSize))
  if (params.vendorId) qs.set('vendorId', params.vendorId)
  const url = `/v2/admin/vendor-plans?${qs.toString()}`

  return apiFetch<{ items: V2AdminVendorPlan[]; total: number }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminCreateVendorPlan(params: {
  accessToken: string
  vendorId: string
  validityAmount: number
  validityUnit: 'DAY' | 'MONTH' | 'YEAR'
  tokens: number
  cost: number
  costUnit: 'USD' | 'EUR'
}): Promise<{ plan: V2AdminVendorPlan }> {
  return apiFetch<{ plan: V2AdminVendorPlan }>('/v2/admin/vendor-plans', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      vendorId: params.vendorId,
      validityAmount: params.validityAmount,
      validityUnit: params.validityUnit,
      tokens: params.tokens,
      cost: params.cost,
      costUnit: params.costUnit,
    },
  })
}

export async function v2AdminCreateConsumer(params: {
  accessToken: string
  tenantId: string
  name: string
  email: string
  tokensGranted?: number
}): Promise<{ consumer: V2AdminConsumer; tenantConsumerSubscription: any }> {
  return apiFetch<{ consumer: V2AdminConsumer; tenantConsumerSubscription: any }>('/v2/admin/consumers', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      tenantId: params.tenantId,
      name: params.name,
      email: params.email,
      tokensGranted: params.tokensGranted,
    },
  })
}

export async function v2AdminCreateAgent(params: {
  accessToken: string
  tenantId: string
  name: string
  agentType: 'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'
  systemPrompt: string
  subscriptionApiKeys?: string[]
}): Promise<{ agent: V2AdminAgent }> {
  return apiFetch<{ agent: V2AdminAgent }>('/v2/admin/agents', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      tenantId: params.tenantId,
      name: params.name,
      agentType: params.agentType,
      systemPrompt: params.systemPrompt,
      subscriptionApiKeys: params.subscriptionApiKeys,
    },
  })
}

export type V2AdminUsageHistoryItem = {
  id: string
  createdAt: string
  status: string
  tenant: { id: string; name: string; email: string | null }
  vendor: { id: string; name: string; provider: string }
  consumer: { id: string; name: string; email: string | null }
  agent: { id: string; name: string; agentType: string }
  dataType: 'TEXT' | 'AUDIO'
  prompt: string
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

export async function v2AdminListUsageHistory(params: {
  accessToken: string
  limit?: number
  cursor?: string | null
  from?: string
  to?: string
  tenantIds?: string[]
  vendorIds?: string[]
  consumerIds?: string[]
  agentIds?: string[]
}): Promise<{ items: V2AdminUsageHistoryItem[]; nextCursor: string | null }> {
  const qs = new URLSearchParams()
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.cursor) qs.set('cursor', params.cursor)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.tenantIds?.length) qs.set('tenantIds', params.tenantIds.join(','))
  if (params.vendorIds?.length) qs.set('vendorIds', params.vendorIds.join(','))
  if (params.consumerIds?.length) qs.set('consumerIds', params.consumerIds.join(','))
  if (params.agentIds?.length) qs.set('agentIds', params.agentIds.join(','))

  const url = `/v2/admin/usage${qs.toString() ? `?${qs.toString()}` : ''}`
  return apiFetch<{ items: V2AdminUsageHistoryItem[]; nextCursor: string | null }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminVendorMcpStatsItem = {
  vendorId: string
  vendorName: string
  provider: string
  requests: number
  successPct: number
  timedOutPct: number
  avgLatencyMs: number | null
  lastResponseAt: string | null
  lastStatus: string | null
  lastVendorHttpStatus: number | null
  lastLatencyMs: number | null
  lastErrorCode: string | null
  lastResponseText: string | null
}

export async function v2AdminListVendorMcpStats(params: {
  accessToken: string
  page?: number
  pageSize?: number
  vendorId?: string
  from?: string
  to?: string
}): Promise<{ total: number; items: V2AdminVendorMcpStatsItem[] }> {
  const qs = new URLSearchParams()
  if (params.page != null) qs.set('page', String(params.page))
  if (params.pageSize != null) qs.set('pageSize', String(params.pageSize))
  if (params.vendorId) qs.set('vendorId', params.vendorId)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)

  const url = `/v2/admin/vendor-mcp-stats${qs.toString() ? `?${qs.toString()}` : ''}`
  return apiFetch<{ total: number; items: V2AdminVendorMcpStatsItem[] }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminSubscription = {
  id: string
  vendorId: string
  tenantId: string
  planId: string
  apiKey: string
  createdAt: string
  updatedAt: string
  vendor?: { id: string; name: string; provider: string; status: string }
  tenant?: { id: string; name: string; email: string | null; status: string }
  plan?: any
}

export async function v2AdminListSubscriptions(params: {
  accessToken: string
  page?: number
  pageSize?: number
  vendorId?: string
  from?: string
  to?: string
}): Promise<{ items: V2AdminSubscription[]; total: number; subscriptions?: V2AdminSubscription[] }> {
  const qs = new URLSearchParams()
  if (params.page != null) qs.set('page', String(params.page))
  if (params.pageSize != null) qs.set('pageSize', String(params.pageSize))
  if (params.vendorId) qs.set('vendorId', params.vendorId)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)

  const url = `/v2/admin/subscriptions${qs.toString() ? `?${qs.toString()}` : ''}`

  const resp = await apiFetch<any>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })

  const items = (resp.items ?? resp.subscriptions ?? []) as V2AdminSubscription[]
  const total = (resp.total ?? (Array.isArray(items) ? items.length : 0)) as number
  return { items, total, subscriptions: resp.subscriptions }
}

export type V2AdminDefaultRateLimit = {
  id: string
  userType: 'ADMIN' | 'VENDOR' | 'TENANT' | 'CONSUMER'
  maxRequestsLimitPerSecond: number
  createdAt: string
  updatedAt: string
}

export async function v2AdminListDefaultRateLimits(params: { accessToken: string }): Promise<{ defaults: V2AdminDefaultRateLimit[] }> {
  return apiFetch<{ defaults: V2AdminDefaultRateLimit[] }>('/v2/admin/rate-limits/defaults', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminCreateDefaultRateLimit(params: {
  accessToken: string
  userType: V2AdminDefaultRateLimit['userType']
  maxRequestsLimitPerSecond: number
}): Promise<{ default: V2AdminDefaultRateLimit }> {
  return apiFetch<{ default: V2AdminDefaultRateLimit }>('/v2/admin/rate-limits/defaults', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      userType: params.userType,
      maxRequestsLimitPerSecond: params.maxRequestsLimitPerSecond,
    },
  })
}

export async function v2AdminUpdateDefaultRateLimit(params: {
  accessToken: string
  userType: V2AdminDefaultRateLimit['userType']
  maxRequestsLimitPerSecond: number
}): Promise<{ default: V2AdminDefaultRateLimit }> {
  return apiFetch<{ default: V2AdminDefaultRateLimit }>(
    `/v2/admin/rate-limits/defaults/${encodeURIComponent(params.userType)}`,
    {
      method: 'PUT',
      headers: { authorization: `Bearer ${params.accessToken}` },
      body: { maxRequestsLimitPerSecond: params.maxRequestsLimitPerSecond },
    },
  )
}

export async function v2AdminDeleteDefaultRateLimit(params: {
  accessToken: string
  userType: V2AdminDefaultRateLimit['userType']
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/v2/admin/rate-limits/defaults/${encodeURIComponent(params.userType)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export type V2AdminMockEmail = {
  id: string
  toEmail: string
  subject: string
  bodyText: string
  createdAt: string
}

export async function v2AdminListMockEmails(params: {
  accessToken: string
  toEmail?: string
  limit?: number
}): Promise<{ emails: V2AdminMockEmail[] }> {
  const qs = new URLSearchParams()
  if (params.toEmail) qs.set('toEmail', params.toEmail)
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit))
  const url = `/v2/admin/mock-emails${qs.toString() ? `?${qs.toString()}` : ''}`

  return apiFetch<{ emails: V2AdminMockEmail[] }>(url, {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2AdminCreateVendor(params: {
  accessToken: string
  name: string
  email: string
  provider?: 'vendorA' | 'vendorB'
  totalTokens: number
}): Promise<{ vendor: any; tempPassword: string }> {
  return apiFetch<{ vendor: any; tempPassword: string }>('/v2/admin/vendors', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      name: params.name,
      email: params.email,
      ...(params.provider ? { provider: params.provider } : {}),
      totalTokens: params.totalTokens,
    },
  })
}

export async function v2AdminCreateTenant(params: {
  accessToken: string
  name: string
  email: string
  accountType: 'INDIVIDUAL' | 'ORGANIZATION'
  organizationName?: string
  organizationAddress?: string
}): Promise<{ tenant: any; tempPassword: string }> {
  return apiFetch<{ tenant: any; tempPassword: string }>('/v2/admin/tenants', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      name: params.name,
      email: params.email,
      accountType: params.accountType,
      organizationName: params.organizationName,
      organizationAddress: params.organizationAddress,
    },
  })
}

export async function v2AdminCreateSubscription(params: {
  accessToken: string
  vendorId: string
  tenantId: string
  planId: string
}): Promise<{ subscription: any }> {
  return apiFetch<{ subscription: any }>('/v2/admin/subscriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      vendorId: params.vendorId,
      tenantId: params.tenantId,
      planId: params.planId,
    },
  })
}
