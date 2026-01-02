export type Provider = 'vendorA' | 'vendorB'

export type Agent = {
  id: string
  tenantId: string
  name: string
  primaryProvider: Provider
  fallbackProvider: Provider | null
  systemPrompt: string
  enabledTools: string[]
  createdAt: string
  updatedAt: string
}

export type UsageRollup = {
  range: { from: string; to: string }
  totals: {
    sessions: number
    responses: number
    tokensIn: number
    tokensOut: number
    costUsd: number
  }
  byProvider: Array<{
    provider: Provider
    responses: number
    tokensIn: number
    tokensOut: number
    costUsd: number
  }>
  topAgentsByCost: Array<{
    agentId: string
    agentName: string
    costUsd: number
    tokensIn: number
    tokensOut: number
  }>
}

export type Transcript = {
  session: { id: string; agentId: string; customerId: string; createdAt: string }
  agent: { id: string; name: string; primaryProvider: Provider; fallbackProvider: Provider | null }
  messages: Array<{ id: string; role: 'user' | 'assistant' | string; content: string; createdAt: string }>
}

export type SendMessageResponse = {
  reply: { message: string }
  metadata: {
    provider: Provider
    tokensIn: number
    tokensOut: number
    costUsd: number
    latencyMs: number
    usedFallback: boolean
    sessionId: string
    userMessageId: string
    assistantMessageId: string
    usageEventId: string
  }
}
