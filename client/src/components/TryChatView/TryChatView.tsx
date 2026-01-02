import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client'
import type { Agent, SendMessageResponse, Transcript } from '../../api/types'
import { newIdempotencyKey } from '../../lib/idempotency'
import styles from './TryChatView.module.scss'

export function TryChatView(props: { apiKey: string; preselectedAgentId?: string }) {
  const [agents, setAgents] = useState<Agent[]>([])
  const [selectedAgentId, setSelectedAgentId] = useState<string>(props.preselectedAgentId ?? '')
  const [customerId, setCustomerId] = useState('cust_demo')

  const [sessionId, setSessionId] = useState<string>('')
  const [transcript, setTranscript] = useState<Transcript | null>(null)

  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastMeta, setLastMeta] = useState<SendMessageResponse['metadata'] | null>(null)

  const selectedAgent = useMemo(() => agents.find((a) => a.id === selectedAgentId) ?? null, [agents, selectedAgentId])

  async function loadAgents() {
    const data = await apiFetch<{ agents: Agent[] }>('/v1/agents', { apiKey: props.apiKey })
    setAgents(data.agents)

    if (!selectedAgentId && data.agents.length > 0) {
      setSelectedAgentId(data.agents[0].id)
    }
  }

  async function loadTranscript(id: string) {
    const data = await apiFetch<Transcript>(`/v1/sessions/${id}`, { apiKey: props.apiKey })
    setTranscript(data)
  }

  useEffect(() => {
    void loadAgents()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.apiKey])

  useEffect(() => {
    if (props.preselectedAgentId) setSelectedAgentId(props.preselectedAgentId)
  }, [props.preselectedAgentId])

  async function createSession() {
    setError(null)
    setLastMeta(null)
    setTranscript(null)
    setSessionId('')

    if (!selectedAgentId) {
      setError('Pick an agent first.')
      return
    }

    try {
      const data = await apiFetch<{ sessionId: string }>('/v1/sessions', {
        apiKey: props.apiKey,
        method: 'POST',
        body: { agentId: selectedAgentId, customerId },
      })

      setSessionId(data.sessionId)
      await loadTranscript(data.sessionId)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to create session')
    }
  }

  async function send() {
    if (!sessionId) {
      setError('Create a session first.')
      return
    }

    const content = message.trim()
    if (!content) return

    setSending(true)
    setError(null)

    try {
      const idem = newIdempotencyKey()
      const res = await apiFetch<SendMessageResponse>(`/v1/sessions/${sessionId}/messages`, {
        apiKey: props.apiKey,
        method: 'POST',
        headers: { 'idempotency-key': idem },
        body: { content },
      })

      setMessage('')
      setLastMeta(res.metadata)
      await loadTranscript(sessionId)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to send message')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={styles.root}>
      <h2 className={styles.title}>Try It</h2>

      {error ? <div className={styles.error}>{error}</div> : null}

      <section className={styles.card}>
        <div className={styles.grid}>
          <label className={styles.label}>
            Agent
            <select className={styles.input} value={selectedAgentId} onChange={(e) => setSelectedAgentId(e.target.value)}>
              <option value="">(select)</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.label}>
            Customer ID
            <input className={styles.input} value={customerId} onChange={(e) => setCustomerId(e.target.value)} />
          </label>

          <div className={styles.actions}>
            <button className={styles.primary} onClick={createSession} disabled={!selectedAgentId}>
              Create Session
            </button>
          </div>
        </div>

        {selectedAgent ? (
          <div className={styles.muted}>
            primary: {selectedAgent.primaryProvider}
            {selectedAgent.fallbackProvider ? `, fallback: ${selectedAgent.fallbackProvider}` : ''}
          </div>
        ) : null}

        {sessionId ? <div className={styles.session}>sessionId: {sessionId}</div> : null}
      </section>

      <section className={styles.card}>
        <div className={styles.cardTitle}>Chat</div>

        <div className={styles.chatBox}>
          {(transcript?.messages ?? []).map((m) => (
            <div key={m.id} className={m.role === 'user' ? styles.userMsg : styles.assistantMsg}>
              <div className={styles.msgRole}>{m.role}</div>
              <div className={styles.msgContent}>{m.content}</div>
            </div>
          ))}
          {!transcript ? <div className={styles.muted}>Create a session to start.</div> : null}
        </div>

        <div className={styles.sendRow}>
          <input
            className={styles.input}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type a message"
            onKeyDown={(e) => {
              if (e.key === 'Enter') void send()
            }}
          />
          <button className={styles.primary} onClick={send} disabled={sending || !message.trim() || !sessionId}>
            Send
          </button>
        </div>

        {lastMeta ? (
          <div className={styles.meta}>
            provider: {lastMeta.provider} | tokens: {lastMeta.tokensIn}+{lastMeta.tokensOut} | cost: ${lastMeta.costUsd.toFixed(6)} | latency: {lastMeta.latencyMs}ms
            {lastMeta.usedFallback ? ' | usedFallback: true' : ''}
          </div>
        ) : null}
      </section>
    </div>
  )
}
