import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AppBar,
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Tab,
  Tabs,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import RefreshIcon from '@mui/icons-material/Refresh'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import { v2TenantLogin } from '../api/v2Auth'
import {
  v2TenantCreateAgent,
  v2TenantCreateConsumer,
  v2TenantDeleteAgent,
  v2TenantDeleteConsumer,
  v2TenantGetBilling,
  v2TenantGetBillingOptions,
  v2TenantListAgents,
  v2TenantListConsumers,
  v2TenantListUsageHistory,
  v2TenantOverview,
  v2TenantUpdateAgent,
  v2TenantUpdateConsumer,
  type V2TenantAgent,
  type V2TenantBilling,
  type V2TenantBillingOptions,
  type V2TenantConsumer,
  type V2TenantUsageHistoryItem,
} from '../api/v2Tenant'
import styles from './TenantPanelPage.module.scss'

type TenantTabKey = 'dashboard' | 'agents' | 'consumers' | 'transactions' | 'billing'

type SelectOption = { id: string; label: string }

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSetItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

function parseCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function toIsoOrUndefined(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const d = new Date(trimmed)
  if (!Number.isFinite(d.getTime())) return undefined
  return d.toISOString()
}

function toLocalDatetimeValue(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(
    date.getMinutes(),
  )}`
}

function downloadTextFile(params: { filename: string; contentType: string; content: string }) {
  const blob = new Blob([params.content], { type: params.contentType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = params.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function toCsvValue(value: unknown): string {
  const s = value == null ? '' : String(value)
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replaceAll('"', '""')}"`
  }
  return s
}

function billingToCsv(b: V2TenantBilling): string {
  const lines: string[] = []
  lines.push(`range_from,${toCsvValue(b.range.from)}`)
  lines.push(`range_to,${toCsvValue(b.range.to)}`)
  lines.push('')

  if (b.totals.subscriptionCharges?.length) {
    lines.push('bill_subscription_prepayments_unit,subscriptions,costBilled')
    for (const r of b.totals.subscriptionCharges) {
      lines.push([r.billedUnit, r.subscriptions, r.costBilled].map(toCsvValue).join(','))
    }
    lines.push('')
  }

  lines.push('totals_requests,totals_tokensUsed,totals_incurredCost,totals_currency')
  lines.push([b.totals.requests, b.totals.tokensUsed, b.totals.incurredCost, b.totals.incurredCostUnit].map(toCsvValue).join(','))
  lines.push('')

  if (b.totals.usageByUnit?.length) {
    lines.push('usage_totals_currency,requests,tokensUsed,incurredCost')
    for (const r of b.totals.usageByUnit) {
      lines.push([r.incurredCostUnit, r.requests, r.tokensUsed, r.incurredCost].map(toCsvValue).join(','))
    }
    lines.push('')
  }

  lines.push('by_day_day,requests,tokensUsed,incurredCost,currency')
  for (const r of b.byDay) {
    lines.push([r.day, r.requests, r.tokensUsed, r.incurredCost, r.incurredCostUnit].map(toCsvValue).join(','))
  }
  lines.push('')

  lines.push('by_agent_agentId,agentName,requests,tokensUsed,incurredCost,currency')
  for (const r of b.byAgent) {
    lines.push([r.agentId, r.agentName, r.requests, r.tokensUsed, r.incurredCost, r.incurredCostUnit].map(toCsvValue).join(','))
  }

  return lines.join('\n')
}

export function TenantPanelPageNew() {
  const STORAGE_TENANT_ACCESS = 'v2_tenant_access_token'
  const STORAGE_TENANT_REFRESH = 'v2_tenant_refresh_token'

  const [tab, setTab] = useState<TenantTabKey>('dashboard')

  const [email, setEmail] = useState('tenant1@example.com')
  const [password, setPassword] = useState('TempPassword123!')
  const [accessToken, setAccessToken] = useState(() => safeGetItem(STORAGE_TENANT_ACCESS) ?? '')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [overview, setOverview] = useState<null | { counts: Record<string, number> }>(null)
  const [agents, setAgents] = useState<V2TenantAgent[]>([])
  const [consumers, setConsumers] = useState<V2TenantConsumer[]>([])
  const [billingOptions, setBillingOptions] = useState<V2TenantBillingOptions | null>(null)

  const [createAgentOpen, setCreateAgentOpen] = useState(false)
  const [agentName, setAgentName] = useState('')
  const [agentType, setAgentType] = useState<V2TenantAgent['agentType']>('CHATBOT')
  const [agentSystemPrompt, setAgentSystemPrompt] = useState('You are a helpful assistant.')
  const [agentSubscriptionApiKeysCsv, setAgentSubscriptionApiKeysCsv] = useState('')

  const [createConsumerOpen, setCreateConsumerOpen] = useState(false)
  const [consumerName, setConsumerName] = useState('')
  const [consumerEmail, setConsumerEmail] = useState('')
  const [consumerTokensGranted, setConsumerTokensGranted] = useState<number>(10000)

  const [editAgentOpen, setEditAgentOpen] = useState(false)
  const [editAgentId, setEditAgentId] = useState('')
  const [editAgentName, setEditAgentName] = useState('')
  const [editAgentType, setEditAgentType] = useState<V2TenantAgent['agentType']>('CHATBOT')
  const [editAgentSystemPrompt, setEditAgentSystemPrompt] = useState('')
  const [editAgentSubscriptionApiKeysCsv, setEditAgentSubscriptionApiKeysCsv] = useState('')

  const [editConsumerOpen, setEditConsumerOpen] = useState(false)
  const [editConsumerId, setEditConsumerId] = useState('')
  const [editConsumerName, setEditConsumerName] = useState('')
  const [editConsumerEmail, setEditConsumerEmail] = useState('')
  const [editConsumerTokensGranted, setEditConsumerTokensGranted] = useState('')

  const [usageItems, setUsageItems] = useState<V2TenantUsageHistoryItem[]>([])
  const [usageNextCursor, setUsageNextCursor] = useState<string | null>(null)
  const [usageLoading, setUsageLoading] = useState(false)
  const [usageFrom, setUsageFrom] = useState(() => toLocalDatetimeValue(new Date(Date.now() - 24 * 60 * 60 * 1000)))
  const [usageTo, setUsageTo] = useState(() => toLocalDatetimeValue(new Date()))
  const [usageVendors, setUsageVendors] = useState<SelectOption[]>([])
  const [usageAgents, setUsageAgents] = useState<SelectOption[]>([])
  const [usageConsumers, setUsageConsumers] = useState<SelectOption[]>([])

  const [billingFrom, setBillingFrom] = useState(() => toLocalDatetimeValue(new Date(Date.now() - 24 * 60 * 60 * 1000)))
  const [billingTo, setBillingTo] = useState(() => toLocalDatetimeValue(new Date()))
  const [billingVendors, setBillingVendors] = useState<SelectOption[]>([])
  const [billingAgents, setBillingAgents] = useState<SelectOption[]>([])
  const [billingConsumers, setBillingConsumers] = useState<SelectOption[]>([])
  const [billingResult, setBillingResult] = useState<V2TenantBilling | null>(null)

  async function login() {
    setError(null)
    setBusy(true)
    try {
      const tokens = await v2TenantLogin({ email, password })
      safeSetItem(STORAGE_TENANT_ACCESS, tokens.accessToken)
      safeSetItem(STORAGE_TENANT_REFRESH, tokens.refreshToken)
      setAccessToken(tokens.accessToken)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function loadOverview() {
    if (!accessToken) return
    setError(null)
    try {
      const data = await v2TenantOverview({ accessToken })
      setOverview(data as any)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function loadAgents() {
    if (!accessToken) return
    setError(null)
    try {
      const resp = await v2TenantListAgents({ accessToken })
      setAgents(resp.agents)
    } catch (e) {
      setAgents([])
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function loadConsumers() {
    if (!accessToken) return
    setError(null)
    try {
      const resp = await v2TenantListConsumers({ accessToken })
      setConsumers(resp.consumers)
    } catch (e) {
      setConsumers([])
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function loadBillingOptions() {
    if (!accessToken) return
    setError(null)
    try {
      const resp = await v2TenantGetBillingOptions({ accessToken })
      setBillingOptions(resp)
    } catch (e) {
      setBillingOptions(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function refreshAll() {
    await Promise.all([loadOverview(), loadBillingOptions(), loadAgents(), loadConsumers()])
  }

  useEffect(() => {
    if (!accessToken) return
    void refreshAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  const vendorOptions = useMemo<SelectOption[]>(() => {
    const raw = billingOptions?.vendors ?? []
    return raw.map((v) => ({ id: v.id, label: v.name }))
  }, [billingOptions])

  const agentOptions = useMemo<SelectOption[]>(() => {
    const raw = billingOptions?.agents ?? []
    return raw.map((a) => ({ id: a.id, label: `${a.name} (${a.agentType})` }))
  }, [billingOptions])

  const consumerOptions = useMemo<SelectOption[]>(() => {
    const raw = billingOptions?.consumers ?? []
    return raw.map((c) => ({ id: c.id, label: `${c.name}${c.email ? ` (${c.email})` : ''}` }))
  }, [billingOptions])

  const agentsColumns = useMemo<GridColDef<V2TenantAgent>[]>(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 180 },
      { field: 'agentType', headerName: 'Type', width: 160 },
      { field: 'status', headerName: 'Status', width: 120 },
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 180,
        valueGetter: (_v, row) => row.createdAt,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
      { field: 'systemPrompt', headerName: 'System Prompt', flex: 2, minWidth: 240 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 220,
        sortable: false,
        filterable: false,
        renderCell: (p) => (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              size="small"
              startIcon={<EditIcon />}
              onClick={() => {
                setEditAgentId(p.row.id)
                setEditAgentName(p.row.name)
                setEditAgentType(p.row.agentType)
                setEditAgentSystemPrompt(p.row.systemPrompt)
                const keys = (p.row as any).subscriptionKeys?.map((k: any) => k.subscription?.apiKey).filter(Boolean) ?? []
                setEditAgentSubscriptionApiKeysCsv(keys.join(', '))
                setEditAgentOpen(true)
              }}
            >
              Edit
            </Button>
            <Button
              size="small"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={async () => {
                if (!accessToken) return
                const ok = window.confirm(`Disable agent "${p.row.name}"?`)
                if (!ok) return
                setError(null)
                try {
                  await v2TenantDeleteAgent({ accessToken, agentId: p.row.id })
                  await loadAgents()
                  await loadBillingOptions()
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              Disable
            </Button>
          </Box>
        ),
      },
    ],
    [accessToken],
  )

  const consumersColumns = useMemo<GridColDef<V2TenantConsumer>[]>(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 180 },
      { field: 'email', headerName: 'Email', flex: 1, minWidth: 220 },
      { field: 'apiKey', headerName: 'Consumer API Key', flex: 1, minWidth: 240 },
      { field: 'tokensGranted', headerName: 'Tokens granted', width: 140, type: 'number' },
      { field: 'tokensRemaining', headerName: 'Tokens remaining', width: 150, type: 'number' },
      {
        field: 'validTill',
        headerName: 'Valid till',
        width: 180,
        valueGetter: (_v, row) => row.validTill,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
      { field: 'status', headerName: 'Status', width: 120 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 260,
        sortable: false,
        filterable: false,
        renderCell: (p) => (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              size="small"
              startIcon={<EditIcon />}
              onClick={() => {
                setEditConsumerId(p.row.id)
                setEditConsumerName(p.row.name)
                setEditConsumerEmail(p.row.email ?? '')
                setEditConsumerTokensGranted(String(p.row.tokensGranted ?? ''))
                setEditConsumerOpen(true)
              }}
            >
              Edit
            </Button>
            <Button
              size="small"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={async () => {
                if (!accessToken) return
                const ok = window.confirm(`Disable consumer "${p.row.name}"?`)
                if (!ok) return
                setError(null)
                try {
                  await v2TenantDeleteConsumer({ accessToken, consumerId: p.row.id })
                  await loadConsumers()
                  await loadBillingOptions()
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              Disable
            </Button>
          </Box>
        ),
      },
    ],
    [accessToken],
  )

  const usageColumns = useMemo<GridColDef<V2TenantUsageHistoryItem>[]>(
    () => [
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 180,
        valueGetter: (_v, row) => row.createdAt,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'vendor',
        headerName: 'Vendor',
        width: 180,
        valueGetter: (_v, row) => row.vendor?.name ?? '',
      },
      {
        field: 'agent',
        headerName: 'Agent',
        width: 180,
        valueGetter: (_v, row) => row.agent?.name ?? '',
      },
      {
        field: 'consumer',
        headerName: 'Consumer',
        width: 200,
        valueGetter: (_v, row) => row.consumer?.name ?? '',
      },
      { field: 'vendorHttpStatus', headerName: 'HTTP', width: 90 },
      { field: 'latencyMs', headerName: 'Latency (ms)', width: 120 },
      { field: 'errorCode', headerName: 'Error code', width: 140 },
      { field: 'errorMessage', headerName: 'Error message', width: 200 },
      { field: 'dataType', headerName: 'Type', width: 110 },
      { field: 'tokensUsed', headerName: 'Tokens', width: 110 },
      { field: 'incurredCost', headerName: 'Cost', width: 110 },
      { field: 'incurredCostUnit', headerName: 'Unit', width: 90 },
      { field: 'prompt', headerName: 'Prompt', flex: 1, minWidth: 260 },
      { field: 'responseText', headerName: 'Response', flex: 2, minWidth: 260 },
    ],
    [],
  )

  async function runCreateAgent() {
    if (!accessToken) return
    setError(null)
    setBusy(true)
    try {
      const keys = agentSubscriptionApiKeysCsv.trim() ? parseCsv(agentSubscriptionApiKeysCsv) : []
      if (keys.length === 0) {
        setError('At least one subscription API key is required.')
        return
      }
      await v2TenantCreateAgent({
        accessToken,
        name: agentName,
        agentType,
        systemPrompt: agentSystemPrompt,
        subscriptionApiKeys: keys,
      })
      setCreateAgentOpen(false)
      setAgentName('')
      setAgentSystemPrompt('You are a helpful assistant.')
      setAgentSubscriptionApiKeysCsv('')
      await loadAgents()
      await loadBillingOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function runCreateConsumer() {
    if (!accessToken) return
    setError(null)
    setBusy(true)
    try {
      await v2TenantCreateConsumer({
        accessToken,
        name: consumerName,
        email: consumerEmail,
        tokensGranted: consumerTokensGranted,
      })
      setCreateConsumerOpen(false)
      setConsumerName('')
      setConsumerEmail('')
      setConsumerTokensGranted(10000)
      await loadBillingOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function loadUsage(params: { append: boolean; cursor?: string }) {
    if (!accessToken) return
    setError(null)
    setUsageLoading(true)
    try {
      const resp = await v2TenantListUsageHistory({
        accessToken,
        limit: 50,
        cursor: params.cursor,
        from: toIsoOrUndefined(usageFrom),
        to: toIsoOrUndefined(usageTo),
        vendorIds: usageVendors.map((v) => v.id),
        agentIds: usageAgents.map((a) => a.id),
        consumerIds: usageConsumers.map((c) => c.id),
      })
      setUsageItems((prev) => (params.append ? [...prev, ...resp.items] : resp.items))
      setUsageNextCursor(resp.nextCursor)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setUsageNextCursor(null)
      if (!params.append) setUsageItems([])
    } finally {
      setUsageLoading(false)
    }
  }

  async function runBilling() {
    if (!accessToken) return
    setError(null)
    setBusy(true)
    try {
      const b = await v2TenantGetBilling({
        accessToken,
        from: toIsoOrUndefined(billingFrom),
        to: toIsoOrUndefined(billingTo),
        vendorIds: billingVendors.map((v) => v.id),
        agentIds: billingAgents.map((a) => a.id),
        consumerIds: billingConsumers.map((c) => c.id),
      })
      setBillingResult(b)
    } catch (e) {
      setBillingResult(null)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!accessToken) {
    return (
      <div className={styles.page}>
        <AppBar position="static">
          <Toolbar>
            <Typography variant="h6">Tenant</Typography>
            <Box className={styles.grow} />
            <Button color="inherit" component={Link} to="/">
              Home
            </Button>
          </Toolbar>
        </AppBar>

        <div className={styles.content}>
          <Paper className={styles.card} sx={{ p: 3 }}>
            <Typography variant="h5">Tenant Login</Typography>
            <Typography variant="body2" sx={{ opacity: 0.8, mt: 1 }}>
              Login with tenant email/password (JWT).
            </Typography>

            <Box sx={{ display: 'grid', gap: 2, mt: 2 }}>
              <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Button variant="contained" onClick={login} disabled={busy}>
                  Login
                </Button>
                <Typography variant="body2" sx={{ opacity: 0.8 }}>
                  Seeded: tenant1@example.com / TempPassword123!
                </Typography>
              </Box>
              {error ? (
                <Alert severity="error">{error}</Alert>
              ) : null}
            </Box>
          </Paper>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component={Link} to="/tenant" color="inherit" sx={{ textDecoration: 'none' }}>
            Tenant
          </Typography>
          <Box className={styles.grow} />
        </Toolbar>
      </AppBar>

      <div className={styles.content}>
        <Paper className={styles.card} sx={{ p: 3 }}>
          <Box className={styles.tabHeader}>
            <Box>
              <Typography variant="h5">Tenant Dashboard</Typography>
              <Typography variant="body2" sx={{ opacity: 0.75, mt: 0.5 }}>
                Use JWT for tenant-wide pages.
              </Typography>
            </Box>
            <Box className={styles.tabHeaderActions}>
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={() => void refreshAll()}
                disabled={busy}
              >
                Refresh
              </Button>
            </Box>
          </Box>

          {error ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          ) : null}

          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab value="dashboard" label="Dashboard" />
            <Tab value="agents" label="Agents" />
            <Tab value="consumers" label="Consumers" />
            <Tab value="transactions" label="Transactions" />
            <Tab value="billing" label="Billing" />
          </Tabs>

          <div className={styles.toolbarSpacer} />

          {tab === 'dashboard' ? (
            <Box className={styles.grid}>
              <Paper className={styles.gridItem6} sx={{ p: 2 }}>
                <Typography variant="h6">Counts</Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  Vendors: {overview?.counts?.vendors ?? 0}
                </Typography>
                <Typography variant="body2">Agents: {overview?.counts?.agents ?? 0}</Typography>
                <Typography variant="body2">Consumers: {overview?.counts?.consumers ?? 0}</Typography>
                <Typography variant="body2">Transactions: {overview?.counts?.transactions ?? 0}</Typography>
              </Paper>
            </Box>
          ) : null}

          {tab === 'agents' ? (
            <>
              <Box className={styles.tabHeader}>
                <Typography variant="h6">Agents</Typography>
                <Box className={styles.tabHeaderActions}>
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() => setCreateAgentOpen(true)}
                    disabled={busy}
                  >
                    Create
                  </Button>
                  <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadAgents()}>
                    Refresh
                  </Button>
                </Box>
              </Box>

              <div className={styles.tableWrap}>
                <DataGrid rows={agents} columns={agentsColumns} disableRowSelectionOnClick />
              </div>
            </>
          ) : null}

          {tab === 'consumers' ? (
            <>
              <Box className={styles.tabHeader}>
                <Typography variant="h6">Consumers</Typography>
                <Box className={styles.tabHeaderActions}>
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() => setCreateConsumerOpen(true)}
                    disabled={busy}
                  >
                    Create
                  </Button>
                  <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadBillingOptions()}>
                    Refresh
                  </Button>
                </Box>
              </Box>

              <div className={styles.tableWrap}>
                <DataGrid rows={consumers} columns={consumersColumns} getRowId={(r) => r.id} disableRowSelectionOnClick />
              </div>
            </>
          ) : null}

          {tab === 'transactions' ? (
            <>
              <Box className={styles.filtersGrid}>
                <TextField
                  label="From (datetime)"
                  type="datetime-local"
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  fullWidth
                  value={usageFrom}
                  onChange={(e) => setUsageFrom(e.target.value)}
                />
                <TextField
                  label="To (datetime)"
                  type="datetime-local"
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  fullWidth
                  value={usageTo}
                  onChange={(e) => setUsageTo(e.target.value)}
                />
                <Autocomplete
                  multiple
                  options={vendorOptions}
                  value={usageVendors}
                  onChange={(_e, v) => setUsageVendors(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Vendors" size="small" fullWidth />}
                />
                <Autocomplete
                  multiple
                  options={agentOptions}
                  value={usageAgents}
                  onChange={(_e, v) => setUsageAgents(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Agents" size="small" fullWidth />}
                />
                <Autocomplete
                  multiple
                  options={consumerOptions}
                  value={usageConsumers}
                  onChange={(_e, v) => setUsageConsumers(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Consumers" size="small" fullWidth />}
                />
              </Box>

              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                <Button variant="contained" onClick={() => void loadUsage({ append: false })} disabled={usageLoading}>
                  Apply
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={() => {
                    setUsageItems([])
                    setUsageNextCursor(null)
                    void loadUsage({ append: false })
                  }}
                  disabled={usageLoading}
                >
                  Refresh
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => void loadUsage({ append: true, cursor: usageNextCursor ?? undefined })}
                  disabled={usageLoading || !usageNextCursor}
                >
                  Load more
                </Button>
              </Box>

              <div className={styles.tableWrap}>
                <DataGrid rows={usageItems} columns={usageColumns} disableRowSelectionOnClick />
              </div>
            </>
          ) : null}

          {tab === 'billing' ? (
            <>
              <Box className={styles.filtersGrid}>
                <TextField
                  label="From (datetime)"
                  type="datetime-local"
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  fullWidth
                  value={billingFrom}
                  onChange={(e) => setBillingFrom(e.target.value)}
                />
                <TextField
                  label="To (datetime)"
                  type="datetime-local"
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  fullWidth
                  value={billingTo}
                  onChange={(e) => setBillingTo(e.target.value)}
                />
                <Autocomplete
                  multiple
                  options={vendorOptions}
                  value={billingVendors}
                  onChange={(_e, v) => setBillingVendors(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Vendors" size="small" fullWidth />}
                />
                <Autocomplete
                  multiple
                  options={agentOptions}
                  value={billingAgents}
                  onChange={(_e, v) => setBillingAgents(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Agents" size="small" fullWidth />}
                />
                <Autocomplete
                  multiple
                  options={consumerOptions}
                  value={billingConsumers}
                  onChange={(_e, v) => setBillingConsumers(v)}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Consumers" size="small" fullWidth />}
                />
              </Box>

              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                <Button variant="contained" onClick={() => void runBilling()} disabled={busy}>
                  Run
                </Button>
                <Button
                  variant="outlined"
                  disabled={!billingResult}
                  onClick={() => {
                    if (!billingResult) return
                    const csv = billingToCsv(billingResult)
                    downloadTextFile({ filename: 'tenant-billing.csv', contentType: 'text/csv', content: csv })
                  }}
                >
                  Download CSV
                </Button>
              </Box>

              {billingResult ? (
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6">Totals</Typography>
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    Requests: {billingResult.totals.requests}
                  </Typography>
                  <Typography variant="body2">Tokens used: {billingResult.totals.tokensUsed}</Typography>
                  <Typography variant="body2">
                    Usage cost: {billingResult.totals.incurredCost} {billingResult.totals.incurredCostUnit}
                  </Typography>
                </Paper>
              ) : (
                <Typography variant="body2" sx={{ opacity: 0.75 }}>
                  Run a billing report to see totals and export CSV.
                </Typography>
              )}
            </>
          ) : null}

          <Dialog open={createAgentOpen} onClose={() => setCreateAgentOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Create Agent</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
              <TextField label="Name" value={agentName} onChange={(e) => setAgentName(e.target.value)} />
              <TextField
                label="Agent type"
                value={agentType}
                onChange={(e) => setAgentType(e.target.value as any)}
                helperText="CHATBOT | VOICEBOT | CHAT_VOICE_BOT"
              />
              <TextField
                label="System prompt"
                value={agentSystemPrompt}
                onChange={(e) => setAgentSystemPrompt(e.target.value)}
                multiline
                minRows={3}
              />
              <TextField
                label="Subscription API keys (optional CSV)"
                value={agentSubscriptionApiKeysCsv}
                onChange={(e) => setAgentSubscriptionApiKeysCsv(e.target.value)}
                helperText="If empty, uses the key in the header"
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCreateAgentOpen(false)}>Cancel</Button>
              <Button
                variant="contained"
                onClick={() => void runCreateAgent()}
                disabled={busy || !agentName.trim() || !agentSubscriptionApiKeysCsv.trim()}
              >
                Create
              </Button>
            </DialogActions>
          </Dialog>

          <Dialog open={editAgentOpen} onClose={() => setEditAgentOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Edit Agent</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
              <TextField label="Name" value={editAgentName} onChange={(e) => setEditAgentName(e.target.value)} />
              <TextField
                label="Agent type"
                value={editAgentType}
                onChange={(e) => setEditAgentType(e.target.value as any)}
                helperText="CHATBOT | VOICEBOT | CHAT_VOICE_BOT"
              />
              <TextField
                label="System prompt"
                value={editAgentSystemPrompt}
                onChange={(e) => setEditAgentSystemPrompt(e.target.value)}
                multiline
                minRows={3}
              />
              <TextField
                label="Subscription API keys (comma separated, required)"
                value={editAgentSubscriptionApiKeysCsv}
                onChange={(e) => setEditAgentSubscriptionApiKeysCsv(e.target.value)}
                placeholder="tenant_sub_key_..."
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEditAgentOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={async () => {
                  if (!accessToken || !editAgentId) return
                  setError(null)
                  setBusy(true)
                  try {
                    const keys = editAgentSubscriptionApiKeysCsv.trim() ? parseCsv(editAgentSubscriptionApiKeysCsv) : []
                    if (keys.length === 0) {
                      setError('At least one subscription API key is required.')
                      return
                    }
                    await v2TenantUpdateAgent({
                      accessToken,
                      agentId: editAgentId,
                      name: editAgentName.trim(),
                      agentType: editAgentType,
                      systemPrompt: editAgentSystemPrompt,
                      subscriptionApiKeys: keys,
                    })
                    setEditAgentOpen(false)
                    await loadAgents()
                    await loadBillingOptions()
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e))
                  } finally {
                    setBusy(false)
                  }
                }}
                disabled={busy || !editAgentName.trim() || !editAgentId || !editAgentSubscriptionApiKeysCsv.trim()}
              >
                Save
              </Button>
            </DialogActions>
          </Dialog>

          <Dialog open={createConsumerOpen} onClose={() => setCreateConsumerOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Create Consumer</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
              <TextField label="Name" value={consumerName} onChange={(e) => setConsumerName(e.target.value)} />
              <TextField label="Email" value={consumerEmail} onChange={(e) => setConsumerEmail(e.target.value)} />
              <TextField
                label="Tokens granted"
                type="number"
                value={consumerTokensGranted}
                onChange={(e) => setConsumerTokensGranted(Number(e.target.value))}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCreateConsumerOpen(false)}>Cancel</Button>
              <Button
                variant="contained"
                onClick={() => void runCreateConsumer()}
                disabled={busy || !consumerName.trim() || !consumerEmail.trim()}
              >
                Create
              </Button>
            </DialogActions>
          </Dialog>

          <Dialog open={editConsumerOpen} onClose={() => setEditConsumerOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Edit Consumer</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
              <TextField label="Name" value={editConsumerName} onChange={(e) => setEditConsumerName(e.target.value)} />
              <TextField label="Email" value={editConsumerEmail} onChange={(e) => setEditConsumerEmail(e.target.value)} />
              <TextField
                label="Tokens granted (resets remaining)"
                type="number"
                value={editConsumerTokensGranted}
                onChange={(e) => setEditConsumerTokensGranted(e.target.value)}
                inputProps={{ min: 1, step: 1 }}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEditConsumerOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={async () => {
                  if (!accessToken || !editConsumerId) return
                  setError(null)
                  setBusy(true)
                  try {
                    const tokensGranted = editConsumerTokensGranted.trim() ? Number(editConsumerTokensGranted) : undefined
                    await v2TenantUpdateConsumer({
                      accessToken,
                      consumerId: editConsumerId,
                      name: editConsumerName.trim(),
                      email: editConsumerEmail.trim(),
                      ...(tokensGranted != null && Number.isFinite(tokensGranted) ? { tokensGranted } : {}),
                    })
                    setEditConsumerOpen(false)
                    await loadConsumers()
                    await loadBillingOptions()
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e))
                  } finally {
                    setBusy(false)
                  }
                }}
                disabled={busy || !editConsumerName.trim() || !editConsumerEmail.trim() || !editConsumerId}
              >
                Save
              </Button>
            </DialogActions>
          </Dialog>
        </Paper>
      </div>
    </div>
  )
}
