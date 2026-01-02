import { apiFetch } from './client'

export type JwtTokens = {
  accessToken: string
  refreshToken: string
}

export type UnifiedLoginResponse = JwtTokens & {
  role: 'ADMIN' | 'VENDOR' | 'TENANT'
}

export async function v2UnifiedLogin(params: { email: string; password: string }): Promise<UnifiedLoginResponse> {
  return apiFetch<UnifiedLoginResponse>('/v2/auth/login', { method: 'POST', body: params })
}

export async function v2AdminLogin(params: { email: string; password: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/admin/login', { method: 'POST', body: params })
}

export async function v2VendorLogin(params: { email: string; password: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/vendor/login', { method: 'POST', body: params })
}

export async function v2TenantLogin(params: { email: string; password: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/tenant/login', { method: 'POST', body: params })
}

export async function v2AdminRefresh(params: { refreshToken: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/admin/refresh', { method: 'POST', body: params })
}

export async function v2VendorRefresh(params: { refreshToken: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/vendor/refresh', { method: 'POST', body: params })
}

export async function v2TenantRefresh(params: { refreshToken: string }): Promise<JwtTokens> {
  return apiFetch<JwtTokens>('/v2/auth/tenant/refresh', { method: 'POST', body: params })
}

export async function v2Logout(params: { refreshToken: string }): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/logout', { method: 'POST', body: params })
}

export async function v2ChangePassword(params: {
  accessToken: string
  newPassword: string
  confirmPassword: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/change-password', {
    method: 'POST',
    headers: { authorization: `Bearer ${params.accessToken}` },
    body: {
      newPassword: params.newPassword,
      confirmPassword: params.confirmPassword,
    },
  })
}

export async function v2VendorRegister(params: {
  name: string
  email: string
  provider?: 'vendorA' | 'vendorB'
  totalTokens: number
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/vendor/register', {
    method: 'POST',
    body: {
      name: params.name,
      email: params.email,
      totalTokens: params.totalTokens,
      ...(params.provider ? { provider: params.provider } : {}),
    },
  })
}

export async function v2TenantRegister(params: {
  name: string
  email: string
  accountType: 'INDIVIDUAL' | 'ORGANIZATION'
  organizationName?: string
  organizationAddress?: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/tenant/register', { method: 'POST', body: params })
}

export async function v2RequestPasswordReset(params: {
  userType: 'VENDOR' | 'TENANT'
  email: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/password-reset/request', { method: 'POST', body: params })
}

export async function v2ConfirmPasswordReset(params: {
  token: string
  newPassword: string
  confirmPassword: string
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/v2/auth/password-reset/confirm', { method: 'POST', body: params })
}
