import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client'
import type { UsageRollup } from '../../api/types'
import styles from './UsageView.module.scss'

function toIsoStartOfDay(date: Date): string {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

function toIsoEndOfDay(date: Date): string {
  const d = new Date(date)
  d.setHours(23, 59, 59, 999)
  return d.toISOString()
}

export function UsageView(props: { apiKey: string }) {
  const [from, setFrom] = useState<string>(() => {
    const now = new Date()
    const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000)
    return toIsoStartOfDay(weekAgo).slice(0, 10)
  })

  const [to, setTo] = useState<string>(() => toIsoEndOfDay(new Date()).slice(0, 10))

  const [data, setData] = useState<UsageRollup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const fromIso = useMemo(() => {
    const d = new Date(from)
    return toIsoStartOfDay(d)
  }, [from])

  const toIso = useMemo(() => {
    const d = new Date(to)
    return toIsoEndOfDay(d)
  }, [to])

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch<UsageRollup>(`/v1/sessions/usage/rollup?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`, {
        apiKey: props.apiKey,
      })
      setData(res)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load usage')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.apiKey])

  return (
    <div className={styles.root}>
      <h2 className={styles.title}>Usage</h2>

      {error ? <div className={styles.error}>{error}</div> : null}

      <section className={styles.card}>
        <div className={styles.filters}>
          <label className={styles.label}>
            From
            <input className={styles.input} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>

          <label className={styles.label}>
            To
            <input className={styles.input} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>

          <div className={styles.actions}>
            <button className={styles.primary} onClick={load} disabled={loading}>
              Refresh
            </button>
          </div>
        </div>

        {data ? (
          <div className={styles.totals}>
            <div>sessions: {data.totals.sessions}</div>
            <div>responses: {data.totals.responses}</div>
            <div>tokens: {data.totals.tokensIn}+{data.totals.tokensOut}</div>
            <div>cost: ${data.totals.costUsd.toFixed(6)}</div>
          </div>
        ) : null}
      </section>

      <section className={styles.card}>
        <div className={styles.cardTitle}>Breakdown by Provider</div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Provider</th>
              <th>Responses</th>
              <th>Tokens In</th>
              <th>Tokens Out</th>
              <th>Cost (USD)</th>
            </tr>
          </thead>
          <tbody>
            {(data?.byProvider ?? []).map((p) => (
              <tr key={p.provider}>
                <td>{p.provider}</td>
                <td>{p.responses}</td>
                <td>{p.tokensIn}</td>
                <td>{p.tokensOut}</td>
                <td>${p.costUsd.toFixed(6)}</td>
              </tr>
            ))}
            {!data ? (
              <tr>
                <td colSpan={5} className={styles.muted}>
                  Load usage to see results.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      <section className={styles.card}>
        <div className={styles.cardTitle}>Top Agents by Cost</div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Agent</th>
              <th>Cost (USD)</th>
              <th>Tokens In</th>
              <th>Tokens Out</th>
            </tr>
          </thead>
          <tbody>
            {(data?.topAgentsByCost ?? []).map((a) => (
              <tr key={a.agentId}>
                <td>{a.agentName}</td>
                <td>${a.costUsd.toFixed(6)}</td>
                <td>{a.tokensIn}</td>
                <td>{a.tokensOut}</td>
              </tr>
            ))}
            {!data ? (
              <tr>
                <td colSpan={4} className={styles.muted}>
                  Load usage to see results.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  )
}
