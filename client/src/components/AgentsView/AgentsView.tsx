import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client'
import type { Agent, Provider } from '../../api/types'
import styles from './AgentsView.module.scss'

type AgentDraft = {
  name: string
  primaryProvider: Provider
  fallbackProvider: Provider | ''
  systemPrompt: string
  enabledToolsCsv: string
}

const defaultDraft: AgentDraft = {
  name: '',
  primaryProvider: 'vendorA',
  fallbackProvider: 'vendorB',
  systemPrompt: 'You are a helpful assistant.',
  enabledToolsCsv: '',
}

function parseTools(csv: string): string[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function AgentsView(props: { apiKey: string; onSelectAgent?: (agentId: string) => void }) {
  const [agents, setAgents] = useState<Agent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [draft, setDraft] = useState<AgentDraft>(defaultDraft)
  const [editing, setEditing] = useState<Record<string, AgentDraft>>({})

  const agentById = useMemo(() => Object.fromEntries(agents.map((a) => [a.id, a])), [agents])

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetch<{ agents: Agent[] }>('/v1/agents', { apiKey: props.apiKey })
      setAgents(data.agents)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load agents')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.apiKey])

  async function createAgent() {
    setError(null)
    try {
      await apiFetch<{ agent: Agent }>('/v1/agents', {
        apiKey: props.apiKey,
        method: 'POST',
        body: {
          name: draft.name,
          primaryProvider: draft.primaryProvider,
          fallbackProvider: draft.fallbackProvider || null,
          systemPrompt: draft.systemPrompt,
          enabledTools: parseTools(draft.enabledToolsCsv),
        },
      })
      setDraft(defaultDraft)
      await refresh()
    } catch (e: any) {
      setError(e?.message ?? 'Failed to create agent')
    }
  }

  async function saveAgent(agentId: string) {
    const d = editing[agentId]
    if (!d) return
    setError(null)
    try {
      await apiFetch<{ agent: Agent }>(`/v1/agents/${agentId}`, {
        apiKey: props.apiKey,
        method: 'PUT',
        body: {
          name: d.name,
          primaryProvider: d.primaryProvider,
          fallbackProvider: d.fallbackProvider || null,
          systemPrompt: d.systemPrompt,
          enabledTools: parseTools(d.enabledToolsCsv),
        },
      })
      setEditing((prev) => {
        const copy = { ...prev }
        delete copy[agentId]
        return copy
      })
      await refresh()
    } catch (e: any) {
      setError(e?.message ?? 'Failed to update agent')
    }
  }

  function startEdit(agent: Agent) {
    setEditing((prev) => ({
      ...prev,
      [agent.id]: {
        name: agent.name,
        primaryProvider: agent.primaryProvider,
        fallbackProvider: agent.fallbackProvider ?? '',
        systemPrompt: agent.systemPrompt,
        enabledToolsCsv: agent.enabledTools.join(', '),
      },
    }))
  }

  return (
    <div className={styles.root}>
      <h2 className={styles.title}>Agents</h2>

      {error ? <div className={styles.error}>{error}</div> : null}

      <section className={styles.card}>
        <div className={styles.cardTitle}>Create Agent</div>
        <div className={styles.grid}>
          <label className={styles.label}>
            Name
            <input className={styles.input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>

          <label className={styles.label}>
            Primary Provider
            <select
              className={styles.input}
              value={draft.primaryProvider}
              onChange={(e) => setDraft({ ...draft, primaryProvider: e.target.value as Provider })}
            >
              <option value="vendorA">vendorA</option>
              <option value="vendorB">vendorB</option>
            </select>
          </label>

          <label className={styles.label}>
            Fallback Provider
            <select
              className={styles.input}
              value={draft.fallbackProvider}
              onChange={(e) => setDraft({ ...draft, fallbackProvider: e.target.value as any })}
            >
              <option value="">(none)</option>
              <option value="vendorA">vendorA</option>
              <option value="vendorB">vendorB</option>
            </select>
          </label>

          <label className={styles.labelFull}>
            System Prompt
            <textarea
              className={styles.textarea}
              rows={4}
              value={draft.systemPrompt}
              onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
            />
          </label>

          <label className={styles.labelFull}>
            Enabled Tools (comma-separated)
            <input
              className={styles.input}
              value={draft.enabledToolsCsv}
              onChange={(e) => setDraft({ ...draft, enabledToolsCsv: e.target.value })}
              placeholder="InvoiceLookup"
            />
          </label>
        </div>

        <div className={styles.actions}>
          <button className={styles.primary} onClick={createAgent} disabled={!draft.name.trim() || !draft.systemPrompt.trim()}>
            Create
          </button>
          <button className={styles.secondary} onClick={refresh} disabled={loading}>
            Refresh
          </button>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardTitle}>Existing Agents</div>
        {loading ? <div className={styles.muted}>Loading…</div> : null}

        <div className={styles.list}>
          {agents.map((a) => {
            const isEditing = !!editing[a.id]
            const draftEdit = editing[a.id]

            return (
              <div key={a.id} className={styles.row}>
                <div className={styles.rowHeader}>
                  <div className={styles.rowTitle}>{a.name}</div>
                  <div className={styles.rowMeta}>
                    primary: {a.primaryProvider}
                    {a.fallbackProvider ? `, fallback: ${a.fallbackProvider}` : ''}
                  </div>
                </div>

                {isEditing && draftEdit ? (
                  <div className={styles.grid}>
                    <label className={styles.label}>
                      Name
                      <input
                        className={styles.input}
                        value={draftEdit.name}
                        onChange={(e) => setEditing({ ...editing, [a.id]: { ...draftEdit, name: e.target.value } })}
                      />
                    </label>

                    <label className={styles.label}>
                      Primary
                      <select
                        className={styles.input}
                        value={draftEdit.primaryProvider}
                        onChange={(e) =>
                          setEditing({ ...editing, [a.id]: { ...draftEdit, primaryProvider: e.target.value as Provider } })
                        }
                      >
                        <option value="vendorA">vendorA</option>
                        <option value="vendorB">vendorB</option>
                      </select>
                    </label>

                    <label className={styles.label}>
                      Fallback
                      <select
                        className={styles.input}
                        value={draftEdit.fallbackProvider}
                        onChange={(e) => setEditing({ ...editing, [a.id]: { ...draftEdit, fallbackProvider: e.target.value as any } })}
                      >
                        <option value="">(none)</option>
                        <option value="vendorA">vendorA</option>
                        <option value="vendorB">vendorB</option>
                      </select>
                    </label>

                    <label className={styles.labelFull}>
                      System Prompt
                      <textarea
                        className={styles.textarea}
                        rows={4}
                        value={draftEdit.systemPrompt}
                        onChange={(e) => setEditing({ ...editing, [a.id]: { ...draftEdit, systemPrompt: e.target.value } })}
                      />
                    </label>

                    <label className={styles.labelFull}>
                      Enabled Tools (comma-separated)
                      <input
                        className={styles.input}
                        value={draftEdit.enabledToolsCsv}
                        onChange={(e) => setEditing({ ...editing, [a.id]: { ...draftEdit, enabledToolsCsv: e.target.value } })}
                      />
                    </label>

                    <div className={styles.actions}>
                      <button className={styles.primary} onClick={() => saveAgent(a.id)}>
                        Save
                      </button>
                      <button
                        className={styles.secondary}
                        onClick={() =>
                          setEditing((prev) => {
                            const copy = { ...prev }
                            delete copy[a.id]
                            return copy
                          })
                        }
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={styles.actions}>
                    <button className={styles.secondary} onClick={() => startEdit(a)}>
                      Edit
                    </button>
                    <button
                      className={styles.secondary}
                      onClick={() => props.onSelectAgent?.(a.id)}
                      disabled={!agentById[a.id]}
                    >
                      Use in Try It
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {agents.length === 0 ? <div className={styles.muted}>No agents yet.</div> : null}
        </div>
      </section>
    </div>
  )
}
