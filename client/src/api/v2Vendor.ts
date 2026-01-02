import { apiFetch } from './client'

export type V2VendorMe = {
  id: string
  name: string
  email: string
  provider: string
  totalTokens: number
  remainingTokens: number
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
}

export type V2VendorPlan = {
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

export type V2VendorSubscription = {
  id: string
  vendorId: string
  tenantId: string
  planId: string
  tokensGranted: number
  tokensRemaining: number
  costBilled: string
  billedUnit: 'USD' | 'EUR'
  apiKey: string
  validTill: string
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  lastUpdatedAt: string
  tenant: { id: string; name: string; email: string; status: 'ACTIVE' | 'DISABLED' }
  plan: V2VendorPlan
}

export type V2TenantLite = {
  id: string
  name: string
  email: string
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
}

export async function v2VendorGetMe(params: { accessToken: string }): Promise<{ vendor: V2VendorMe | null }> {
  return apiFetch<{ vendor: V2VendorMe | null }>('/v2/vendor/me', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2VendorUpdateMe(params: { accessToken: string; totalTokens: number }): Promise<{ vendor: V2VendorMe | null }> {
  return apiFetch<{ vendor: V2VendorMe | null }>('/v2/vendor/me', {
    method: 'PATCH',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: { totalTokens: params.totalTokens },
  })
}

export async function v2VendorListPlans(params: { accessToken: string }): Promise<{ plans: V2VendorPlan[] }> {
  return apiFetch<{ plans: V2VendorPlan[] }>('/v2/vendor/plans', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2VendorListSubscriptions(params: { accessToken: string }): Promise<{ subscriptions: V2VendorSubscription[] }> {
  return apiFetch<{ subscriptions: V2VendorSubscription[] }>('/v2/vendor/subscriptions', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2VendorCreatePlan(params: {
  accessToken: string
  validityAmount: number
  validityUnit: 'DAY' | 'MONTH' | 'YEAR'
  tokens: number
  cost?: number
  costUnit?: 'USD' | 'EUR'
}): Promise<{ plan: V2VendorPlan }> {
  return apiFetch<{ plan: V2VendorPlan }>('/v2/vendor/plans', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      validityAmount: params.validityAmount,
      validityUnit: params.validityUnit,
      tokens: params.tokens,
      cost: params.cost ?? 0,
      costUnit: params.costUnit ?? 'USD',
    },
  })
}

export async function v2VendorUpdatePlan(params: {
  accessToken: string
  planId: string
  validityAmount?: number
  validityUnit?: 'DAY' | 'MONTH' | 'YEAR'
  tokens?: number
  cost?: number
  costUnit?: 'USD' | 'EUR'
  status?: 'ACTIVE' | 'DISABLED'
}): Promise<{ plan: V2VendorPlan }> {
  return apiFetch<{ plan: V2VendorPlan }>(`/v2/vendor/plans/${encodeURIComponent(params.planId)}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      ...(typeof params.validityAmount === 'number' ? { validityAmount: params.validityAmount } : {}),
      ...(params.validityUnit ? { validityUnit: params.validityUnit } : {}),
      ...(typeof params.tokens === 'number' ? { tokens: params.tokens } : {}),
      ...(typeof params.cost === 'number' ? { cost: params.cost } : {}),
      ...(params.costUnit ? { costUnit: params.costUnit } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
  })
}

export async function v2VendorListTenants(params: { accessToken: string }): Promise<{ tenants: V2TenantLite[] }> {
  return apiFetch<{ tenants: V2TenantLite[] }>('/v2/vendor/tenants', {
    headers: { authorization: `Bearer ${params.accessToken}` },
  })
}

export async function v2VendorCreateSubscription(params: {
  accessToken: string
  tenantId: string
  planId: string
}): Promise<{ subscription: V2VendorSubscription }> {
  return apiFetch<{ subscription: V2VendorSubscription }>('/v2/vendor/subscriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      tenantId: params.tenantId,
      planId: params.planId,
    },
  })
}
