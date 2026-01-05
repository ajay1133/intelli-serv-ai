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
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material'
import RefreshIcon from '@mui/icons-material/Refresh'
import AddIcon from '@mui/icons-material/Add'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { v2ChangePassword, v2VendorLogin } from '../api/v2Auth'
import {
  v2VendorCreatePlan,
  v2VendorCreateSubscription,
  v2VendorGetMe,
  v2VendorListAgents,
  v2VendorListConsumers,
  v2VendorListPlans,
  v2VendorListSubscriptions,
  v2VendorListTenants,
  v2VendorListUsageHistory,
  v2VendorUpdateMe,
  v2VendorUpdatePlan,
  type V2VendorAgentLite,
  type V2VendorConsumerLite,
  type V2VendorUsageHistoryItem,
  type V2TenantLite,
  type V2VendorPlan,
  type V2VendorSubscription,
} from '../api/v2Vendor'

type ValidityUnit = 'DAY' | 'MONTH' | 'YEAR'

type VendorTabKey = 'account' | 'tokens' | 'plans' | 'subscriptions' | 'transactions' | 'password'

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

export function VendorPanelPage() {
  const STORAGE_VENDOR_ACCESS = 'v2_vendor_access_token'
  const STORAGE_VENDOR_REFRESH = 'v2_vendor_refresh_token'

  const [tab, setTab] = useState<VendorTabKey>('account')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accessToken, setAccessToken] = useState(() => safeGetItem(STORAGE_VENDOR_ACCESS) ?? '')

  const [me, setMe] = useState<any>(null)
  const [plans, setPlans] = useState<V2VendorPlan[]>([])
  const [subs, setSubs] = useState<V2VendorSubscription[]>([])
  const [tenants, setTenants] = useState<V2TenantLite[]>([])
  const [consumers, setConsumers] = useState<V2VendorConsumerLite[]>([])
  const [agents, setAgents] = useState<V2VendorAgentLite[]>([])

  const [txFrom, setTxFrom] = useState('')
  const [txTo, setTxTo] = useState('')
  const [txTenant, setTxTenant] = useState<V2TenantLite | null>(null)
  const [txConsumer, setTxConsumer] = useState<V2VendorConsumerLite | null>(null)
  const [txAgent, setTxAgent] = useState<V2VendorAgentLite | null>(null)
  const [txLimit, setTxLimit] = useState(50)
  const [txCursor, setTxCursor] = useState<string | null>(null)
  const [txCursorHistory, setTxCursorHistory] = useState<string[]>([])
  const [txNextCursor, setTxNextCursor] = useState<string | null>(null)
  const [txItems, setTxItems] = useState<V2VendorUsageHistoryItem[]>([])

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [vendorTotalTokens, setVendorTotalTokens] = useState('')

  const [planValidityAmount, setPlanValidityAmount] = useState('1')
  const [planValidityUnit, setPlanValidityUnit] = useState<ValidityUnit>('MONTH')
  const [planTokens, setPlanTokens] = useState('1000')
  const [planCost, setPlanCost] = useState('0')
  const [planCostUnit, setPlanCostUnit] = useState<'USD' | 'EUR'>('USD')

  const [editPlanId, setEditPlanId] = useState<string>('')
  const [editPlanValidityAmount, setEditPlanValidityAmount] = useState<string>('')
  const [editPlanValidityUnit, setEditPlanValidityUnit] = useState<ValidityUnit>('MONTH')
  const [editPlanTokens, setEditPlanTokens] = useState<string>('')
  const [editPlanCost, setEditPlanCost] = useState<string>('')
  const [editPlanCostUnit, setEditPlanCostUnit] = useState<'USD' | 'EUR'>('USD')
  const [editPlanStatus, setEditPlanStatus] = useState<'ACTIVE' | 'DISABLED'>('ACTIVE')

  const [newSubTenantId, setNewSubTenantId] = useState('')
  const [newSubPlanId, setNewSubPlanId] = useState('')
  const [createdSubApiKey, setCreatedSubApiKey] = useState<string | null>(null)

  const [createPlanOpen, setCreatePlanOpen] = useState(false)
  const [editPlanOpen, setEditPlanOpen] = useState(false)
  const [createSubscriptionOpen, setCreateSubscriptionOpen] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Keep seeded defaults for convenience
    const savedEmail = safeGetItem('v2_vendor_email')
    const savedPw = safeGetItem('v2_vendor_password')
    setEmail(savedEmail || 'vendorA@example.com')
    setPassword(savedPw || 'TempPassword123!')
  }, [])

  const loggedIn = accessToken.trim().length > 0

  const activePlanOptions = useMemo(() => plans.filter((p) => p.status === 'ACTIVE'), [plans])

  const planColumns = useMemo<GridColDef<V2VendorPlan>[]>(
    () => [
      {
        field: 'validity',
        headerName: 'Validity',
        width: 160,
        valueGetter: (_v, r) => `${r.validityAmount} ${r.validityUnit}`,
      },
      { field: 'tokens', headerName: 'Tokens', width: 120, type: 'number' },
      {
        field: 'cost',
        headerName: 'Cost',
        width: 150,
        valueGetter: (_v, r) => `${r.cost} ${r.costUnit}`,
      },
      { field: 'status', headerName: 'Status', width: 120 },
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 180,
        valueGetter: (_v, r) => r.createdAt,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
    ],
    [],
  )

  const subscriptionColumns = useMemo<GridColDef<V2VendorSubscription>[]>(
    () => [
      { field: 'tenant', headerName: 'Tenant', flex: 1, minWidth: 180, valueGetter: (_v, r) => r.tenant?.name ?? '' },
      {
        field: 'plan',
        headerName: 'Plan',
        flex: 1,
        minWidth: 240,
        valueGetter: (_v, r) => `${r.plan.tokens} tokens • ${r.plan.validityAmount} ${r.plan.validityUnit}`,
      },
      { field: 'tokensGranted', headerName: 'Tokens granted', width: 140, type: 'number' },
      { field: 'tokensRemaining', headerName: 'Tokens remaining', width: 150, type: 'number' },
      {
        field: 'costBilled',
        headerName: 'Cost billed',
        width: 140,
        valueGetter: (_v, r) => `${r.costBilled} ${r.billedUnit}`,
      },
      {
        field: 'validTill',
        headerName: 'Valid till',
        width: 180,
        valueGetter: (_v, r) => r.validTill,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
      { field: 'status', headerName: 'Status', width: 120 },
      { field: 'apiKey', headerName: 'Tenant API Key', flex: 1, minWidth: 240 },
    ],
    [],
  )

  const txColumns = useMemo<GridColDef<V2VendorUsageHistoryItem>[]>(
    () => [
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 180,
        valueGetter: (_v, r) => r.createdAt,
        renderCell: (p) => {
          const d = p.value ? new Date(String(p.value)) : null
          return <>{d && Number.isFinite(d.getTime()) ? d.toLocaleString() : ''}</>
        },
      },
      { field: 'status', headerName: 'Status', width: 110 },
      { field: 'tenant', headerName: 'Tenant', width: 180, valueGetter: (_v, r) => r.tenant?.name ?? '' },
      { field: 'consumer', headerName: 'Consumer', width: 180, valueGetter: (_v, r) => r.consumer?.name ?? '' },
      { field: 'agent', headerName: 'Agent', width: 180, valueGetter: (_v, r) => r.agent?.name ?? '' },
      { field: 'vendorHttpStatus', headerName: 'HTTP', width: 90 },
      { field: 'latencyMs', headerName: 'Latency (ms)', width: 120 },
      { field: 'errorCode', headerName: 'Error code', width: 140 },
      { field: 'errorMessage', headerName: 'Error message', width: 200 },
      { field: 'tokensUsed', headerName: 'Tokens', width: 110 },
      { field: 'incurredCost', headerName: 'Cost', width: 110 },
      { field: 'incurredCostUnit', headerName: 'Unit', width: 90 },
      { field: 'prompt', headerName: 'Prompt', flex: 1, minWidth: 260 },
      { field: 'responseText', headerName: 'Response', flex: 2, minWidth: 260 },
      {
        field: 'audio',
        headerName: 'Audio',
        width: 140,
        sortable: false,
        filterable: false,
        renderCell: (p) => {
          const url = p.row.audio?.playbackUrl
          if (!url) return <>-</>
          return (
            <Button size="small" component="a" href={url} target="_blank" rel="noreferrer">
              Play
            </Button>
          )
        },
      },
    ],
    [],
  )

  async function refresh() {
    if (!loggedIn) return
    setError(null)
    setLoading(true)
    try {
      const [meResp, plansResp, subsResp, tenantsResp, consumersResp, agentsResp] = await Promise.all([
        v2VendorGetMe({ accessToken }),
        v2VendorListPlans({ accessToken }),
        v2VendorListSubscriptions({ accessToken }),
        v2VendorListTenants({ accessToken }),
        v2VendorListConsumers({ accessToken }),
        v2VendorListAgents({ accessToken }),
      ])
      setMe(meResp.vendor)
      setPlans(plansResp.plans)
      setSubs(subsResp.subscriptions)
      setTenants(tenantsResp.tenants)
      setConsumers(consumersResp.consumers)
      setAgents(agentsResp.agents)

      setVendorTotalTokens(meResp.vendor ? String(meResp.vendor.totalTokens) : '')
    } catch (e) {
      setMe(null)
      setPlans([])
      setSubs([])
      setTenants([])
      setConsumers([])
      setAgents([])
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function loadTxPage(params?: { cursor?: string | null }) {
    if (!loggedIn) return
    setError(null)
    setLoading(true)
    try {
      const resp = await v2VendorListUsageHistory({
        accessToken,
        limit: txLimit,
        cursor: params?.cursor ?? txCursor,
        from: txFrom ? new Date(txFrom).toISOString() : undefined,
        to: txTo ? new Date(txTo).toISOString() : undefined,
        tenantIds: txTenant ? [txTenant.id] : undefined,
        consumerIds: txConsumer ? [txConsumer.id] : undefined,
        agentIds: txAgent ? [txAgent.id] : undefined,
      })
      setTxItems(resp.items)
      setTxNextCursor(resp.nextCursor)
    } catch (e) {
      setTxItems([])
      setTxNextCursor(null)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function applyTxFilters() {
    setTxCursorHistory([])
    setTxCursor(null)
    await loadTxPage({ cursor: null })
  }

  async function nextTxPage() {
    if (!txNextCursor) return
    setTxCursorHistory((prev) => [...prev, txCursor ?? ''])
    setTxCursor(txNextCursor)
    await loadTxPage({ cursor: txNextCursor })
  }

  async function prevTxPage() {
    if (txCursorHistory.length === 0) return
    const prev = txCursorHistory[txCursorHistory.length - 1]
    setTxCursorHistory((h) => h.slice(0, -1))
    const cursor = prev || null
    setTxCursor(cursor)
    await loadTxPage({ cursor })
  }

  useEffect(() => {
    if (!loggedIn) return
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'transactions') return
    void loadTxPage({ cursor: txCursor })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  async function login() {
    setLoading(true)
    setError(null)
    try {
      const e = email.trim()
      if (!e || !password) return
      safeSetItem('v2_vendor_email', e)
      safeSetItem('v2_vendor_password', password)

      const tokens = await v2VendorLogin({ email: e, password })
      safeSetItem(STORAGE_VENDOR_ACCESS, tokens.accessToken)
      safeSetItem(STORAGE_VENDOR_REFRESH, tokens.refreshToken)
      setAccessToken(tokens.accessToken)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function changePassword() {
    if (!loggedIn) return
    setLoading(true)
    setError(null)
    try {
      await v2ChangePassword({ accessToken, newPassword, confirmPassword })
      setNewPassword('')
      setConfirmPassword('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function createPlan() {
    if (!loggedIn) return
    const validityAmount = Number(planValidityAmount)
    const tokens = Number(planTokens)
    const cost = Number(planCost)
    if (!Number.isFinite(validityAmount) || !Number.isInteger(validityAmount) || validityAmount < 1) {
      setError('validity amount must be a positive integer')
      return
    }
    if (!Number.isFinite(tokens) || !Number.isFinite(cost)) {
      setError('tokens and cost must be numbers')
      return
    }

    setLoading(true)
    setError(null)
    try {
      await v2VendorCreatePlan({
        accessToken,
        validityAmount,
        validityUnit: planValidityUnit,
        tokens,
        cost,
        costUnit: planCostUnit,
      })
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function saveVendorTokens() {
    if (!loggedIn) return
    const totalTokens = Number(vendorTotalTokens)
    if (!Number.isFinite(totalTokens) || totalTokens < 0) {
      setError('totalTokens must be a non-negative number')
      return
    }

    setLoading(true)
    setError(null)
    try {
      await v2VendorUpdateMe({ accessToken, totalTokens })
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  function loadPlanForEdit(planId: string) {
    const p = plans.find((x) => x.id === planId)
    if (!p) return
    setEditPlanId(p.id)
    setEditPlanTokens(String(p.tokens))
    setEditPlanCost(String(p.cost))
    setEditPlanCostUnit(p.costUnit)
    setEditPlanStatus(p.status)
    setEditPlanValidityAmount(String(p.validityAmount))
    setEditPlanValidityUnit(p.validityUnit)
  }

  async function updatePlan() {
    if (!loggedIn) return
    if (!editPlanId) {
      setError('Select a plan to edit')
      return
    }

    const validityAmount = Number(editPlanValidityAmount)

    const tokens = Number(editPlanTokens)
    const cost = Number(editPlanCost)
    if (!Number.isFinite(tokens) || !Number.isFinite(cost)) {
      setError('Edit tokens and cost must be numbers')
      return
    }

    if (!Number.isFinite(validityAmount) || !Number.isInteger(validityAmount) || validityAmount < 1) {
      setError('Edit validity amount must be a positive integer')
      return
    }

    setLoading(true)
    setError(null)
    try {
      await v2VendorUpdatePlan({
        accessToken,
        planId: editPlanId,
        validityAmount,
        validityUnit: editPlanValidityUnit,
        tokens,
        cost,
        costUnit: editPlanCostUnit,
        status: editPlanStatus,
      })
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function createSubscription() {
    if (!loggedIn) return
    if (!newSubTenantId || !newSubPlanId) {
      setError('Select both a tenant and a plan')
      return
    }

    setLoading(true)
    setError(null)
    setCreatedSubApiKey(null)
    try {
      const resp = await v2VendorCreateSubscription({ accessToken, tenantId: newSubTenantId, planId: newSubPlanId })
      setCreatedSubApiKey(resp.subscription.apiKey)
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  if (!loggedIn) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
        <AppBar position="static">
          <Toolbar>
            <Typography variant="h6">Vendor</Typography>
            <Box sx={{ flex: 1 }} />
            <Button color="inherit" component={Link} to="/">
              Home
            </Button>
          </Toolbar>
        </AppBar>

        <Box sx={{ p: 3, display: 'grid', placeItems: 'start center' }}>
          <Paper sx={{ p: 3, width: 900, maxWidth: '92vw' }}>
            <Typography variant="h5">Vendor Login</Typography>
            <Typography variant="body2" sx={{ opacity: 0.8, mt: 1 }}>
              Login with vendor email/password (JWT).
            </Typography>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 2 }}>
              <Button component={Link} to="/vendor/signup" variant="text">
                Create vendor account
              </Button>
              <Button component={Link} to="/reset-password" variant="text">
                Forgot password
              </Button>
            </Box>

            <Box sx={{ display: 'grid', gap: 2, mt: 2 }}>
              <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />

              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Button variant="contained" onClick={() => void login()} disabled={!email.trim() || !password || loading}>
                  {loading ? 'Logging in…' : 'Login'}
                </Button>
                <Typography variant="body2" sx={{ opacity: 0.8 }}>
                  Seeded: vendorA@example.com / TempPassword123!
                </Typography>
              </Box>

              {error ? (
                <Alert severity="error">{error}</Alert>
              ) : null}
            </Box>
          </Paper>
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component={Link} to="/vendor" color="inherit" sx={{ textDecoration: 'none' }}>
            Vendor
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Typography variant="body2" sx={{ opacity: 0.85, mr: 2 }}>
            {email}
          </Typography>
          <Button variant="outlined" color="inherit" startIcon={<RefreshIcon />} onClick={() => void refresh()} disabled={loading}>
            Refresh
          </Button>
        </Toolbar>
      </AppBar>

      <Box sx={{ p: 3, display: 'grid', placeItems: 'start center' }}>
        <Paper sx={{ p: 3, width: 1000, maxWidth: '96vw' }}>
          {error ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          ) : null}

          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab value="account" label="Account" />
            <Tab value="tokens" label="Tokens" />
            <Tab value="plans" label="Plans" />
            <Tab value="subscriptions" label="Subscriptions" />
            <Tab value="transactions" label="Transactions" />
            <Tab value="password" label="Change Password" />
          </Tabs>

          <Box sx={{ height: 16 }} />

          {tab === 'account' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="h6">Vendor</Typography>
              <Paper variant="outlined" sx={{ p: 2 }}>
                {me ? (
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '180px 1fr',
                      gap: 1,
                      maxWidth: 720,
                      alignItems: 'center',
                    }}
                  >
                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      Name
                    </Typography>
                    <Typography variant="body2">{String(me.name ?? '')}</Typography>

                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      Email
                    </Typography>
                    <Typography variant="body2">{String(me.email ?? '')}</Typography>

                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      Status
                    </Typography>
                    <Typography variant="body2">{String(me.status ?? '')}</Typography>

                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      Total tokens
                    </Typography>
                    <Typography variant="body2">{String(me.totalTokens ?? '')}</Typography>

                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      Remaining tokens
                    </Typography>
                    <Typography variant="body2">{String(me.remainingTokens ?? '')}</Typography>
                  </Box>
                ) : (
                  <Typography variant="body2" sx={{ opacity: 0.75 }}>
                    -
                  </Typography>
                )}
              </Paper>
            </Box>
          ) : null}

          {tab === 'tokens' ? (
            <Box sx={{ display: 'grid', gap: 2, maxWidth: 640 }}>
              <Typography variant="h6">Tokens</Typography>
              <TextField
                label="Total tokens (pool)"
                value={vendorTotalTokens}
                onChange={(e) => setVendorTotalTokens(e.target.value)}
                placeholder="100000"
                size="small"
              />
              <Button variant="contained" onClick={() => void saveVendorTokens()} disabled={loading || !vendorTotalTokens.trim()}>
                Save total tokens
              </Button>
              <Typography variant="body2" sx={{ opacity: 0.75 }}>
                Remaining tokens are used for allocating new subscriptions. Subscriptions consume their own token buckets at runtime.
              </Typography>
            </Box>
          ) : null}

          {tab === 'transactions' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="h6">Transactions</Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button variant="outlined" onClick={() => void prevTxPage()} disabled={loading || txCursorHistory.length === 0}>
                    Prev
                  </Button>
                  <Button variant="outlined" onClick={() => void nextTxPage()} disabled={loading || !txNextCursor}>
                    Next
                  </Button>
                </Box>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
                <Autocomplete
                  options={tenants}
                  value={txTenant}
                  onChange={(_e, v) => setTxTenant(v)}
                  getOptionLabel={(o) => o.name}
                  renderInput={(params) => <TextField {...params} label="Tenant" size="small" fullWidth />}
                  disabled={loading}
                />

                <Autocomplete
                  options={consumers}
                  value={txConsumer}
                  onChange={(_e, v) => setTxConsumer(v)}
                  getOptionLabel={(o) => o.name}
                  renderInput={(params) => <TextField {...params} label="Consumer" size="small" fullWidth />}
                  disabled={loading}
                />

                <Autocomplete
                  options={agents}
                  value={txAgent}
                  onChange={(_e, v) => setTxAgent(v)}
                  getOptionLabel={(o) => (o.tenant ? `${o.name} (${o.tenant.name})` : o.name)}
                  renderInput={(params) => <TextField {...params} label="Agent" size="small" fullWidth />}
                  disabled={loading}
                />

                <TextField
                  label="Page size"
                  type="number"
                  size="small"
                  fullWidth
                  value={txLimit}
                  onChange={(e) => setTxLimit(Number(e.target.value))}
                  disabled={loading}
                />

                <TextField
                  label="From"
                  type="datetime-local"
                  size="small"
                  fullWidth
                  value={txFrom}
                  onChange={(e) => setTxFrom(e.target.value)}
                  disabled={loading}
                  InputLabelProps={{ shrink: true }}
                />

                <TextField
                  label="To"
                  type="datetime-local"
                  size="small"
                  fullWidth
                  value={txTo}
                  onChange={(e) => setTxTo(e.target.value)}
                  disabled={loading}
                  InputLabelProps={{ shrink: true }}
                />

                <Button variant="contained" onClick={() => void applyTxFilters()} disabled={loading}>
                  Apply
                </Button>
                <div />
              </Box>

              <div style={{ width: '100%' }}>
                <DataGrid rows={txItems} columns={txColumns} getRowId={(r) => r.id} disableRowSelectionOnClick loading={loading} />
              </div>
            </Box>
          ) : null}

          {tab === 'plans' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="h6">Plans</Typography>
                <Box sx={{ flex: 1 }} />
                <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setCreatePlanOpen(true)} disabled={loading}>
                  Create plan
                </Button>
                <Button variant="outlined" onClick={() => setEditPlanOpen(true)} disabled={loading || plans.length === 0}>
                  Edit plan
                </Button>
              </Box>

              <div style={{ height: 460, width: '100%' }}>
                <DataGrid
                  rows={plans}
                  columns={planColumns}
                  getRowId={(r) => r.id}
                  disableRowSelectionOnClick
                  loading={loading}
                  pageSizeOptions={[10, 25, 50, 100]}
                />
              </div>
            </Box>
          ) : null}

          {tab === 'subscriptions' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="h6">Tenant subscriptions</Typography>
                <Box sx={{ flex: 1 }} />
                <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateSubscriptionOpen(true)} disabled={loading}>
                  Create subscription
                </Button>
              </Box>

              {createdSubApiKey ? (
                <Typography variant="body2">
                  Created subscription API key: <span style={{ fontFamily: 'monospace' }}>{createdSubApiKey}</span>
                </Typography>
              ) : null}

              <div style={{ height: 460, width: '100%' }}>
                <DataGrid
                  rows={subs}
                  columns={subscriptionColumns}
                  getRowId={(r) => r.id}
                  disableRowSelectionOnClick
                  loading={loading}
                  pageSizeOptions={[10, 25, 50, 100]}
                />
              </div>
              <Typography variant="body2" sx={{ opacity: 0.75 }}>
                The API key is saved to mock email for the tenant (see Admin → mock-emails).
              </Typography>
            </Box>
          ) : null}

          {tab === 'password' ? (
            <Box sx={{ display: 'grid', gap: 2, maxWidth: 520 }}>
              <Typography variant="h6">Change password</Typography>
              <TextField
                label="New password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                size="small"
              />
              <TextField
                label="Confirm password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                size="small"
              />
              <Button variant="contained" onClick={() => void changePassword()} disabled={loading || !newPassword || !confirmPassword}>
                Change password
              </Button>
            </Box>
          ) : null}
        </Paper>
      </Box>

      <Dialog open={createPlanOpen} onClose={() => setCreatePlanOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create plan</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
          <TextField
            label="Validity amount"
            type="number"
            value={planValidityAmount}
            onChange={(e) => setPlanValidityAmount(e.target.value)}
            inputProps={{ min: 1, step: 1 }}
            size="small"
          />
          <FormControl size="small">
            <InputLabel id="vendor-plan-validity-unit">Validity unit</InputLabel>
            <Select
              labelId="vendor-plan-validity-unit"
              label="Validity unit"
              value={planValidityUnit}
              onChange={(e) => setPlanValidityUnit(e.target.value as ValidityUnit)}
            >
              <MenuItem value="DAY">Days</MenuItem>
              <MenuItem value="MONTH">Months</MenuItem>
              <MenuItem value="YEAR">Years</MenuItem>
            </Select>
          </FormControl>
          <TextField label="Tokens" value={planTokens} onChange={(e) => setPlanTokens(e.target.value)} size="small" />
          <TextField label="Cost" value={planCost} onChange={(e) => setPlanCost(e.target.value)} size="small" />
          <FormControl size="small">
            <InputLabel id="vendor-plan-cost-unit">Cost unit</InputLabel>
            <Select
              labelId="vendor-plan-cost-unit"
              label="Cost unit"
              value={planCostUnit}
              onChange={(e) => setPlanCostUnit(e.target.value as any)}
            >
              <MenuItem value="USD">USD</MenuItem>
              <MenuItem value="EUR">EUR</MenuItem>
            </Select>
          </FormControl>
          <Typography variant="body2" sx={{ opacity: 0.75 }}>
            Plans define tokens + billing + validity period for new subscriptions.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreatePlanOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={async () => {
              await createPlan()
              setCreatePlanOpen(false)
            }}
            disabled={loading}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={editPlanOpen} onClose={() => setEditPlanOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit plan</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
          <FormControl size="small">
            <InputLabel id="vendor-edit-plan">Plan</InputLabel>
            <Select
              labelId="vendor-edit-plan"
              label="Plan"
              value={editPlanId}
              onChange={(e) => {
                const id = e.target.value
                setEditPlanId(id)
                if (id) loadPlanForEdit(id)
              }}
            >
              <MenuItem value="">-- select --</MenuItem>
              {plans.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.tokens} tokens, {p.cost} {p.costUnit}, valid for {p.validityAmount} {p.validityUnit} ({p.status})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            label="Validity amount"
            type="number"
            value={editPlanValidityAmount}
            onChange={(e) => setEditPlanValidityAmount(e.target.value)}
            inputProps={{ min: 1, step: 1 }}
            size="small"
            disabled={!editPlanId}
          />
          <FormControl size="small" disabled={!editPlanId}>
            <InputLabel id="vendor-edit-validity-unit">Validity unit</InputLabel>
            <Select
              labelId="vendor-edit-validity-unit"
              label="Validity unit"
              value={editPlanValidityUnit}
              onChange={(e) => setEditPlanValidityUnit(e.target.value as ValidityUnit)}
            >
              <MenuItem value="DAY">Days</MenuItem>
              <MenuItem value="MONTH">Months</MenuItem>
              <MenuItem value="YEAR">Years</MenuItem>
            </Select>
          </FormControl>
          <TextField
            label="Tokens"
            value={editPlanTokens}
            onChange={(e) => setEditPlanTokens(e.target.value)}
            size="small"
            disabled={!editPlanId}
          />
          <TextField
            label="Cost"
            value={editPlanCost}
            onChange={(e) => setEditPlanCost(e.target.value)}
            size="small"
            disabled={!editPlanId}
          />
          <FormControl size="small" disabled={!editPlanId}>
            <InputLabel id="vendor-edit-cost-unit">Cost unit</InputLabel>
            <Select
              labelId="vendor-edit-cost-unit"
              label="Cost unit"
              value={editPlanCostUnit}
              onChange={(e) => setEditPlanCostUnit(e.target.value as any)}
            >
              <MenuItem value="USD">USD</MenuItem>
              <MenuItem value="EUR">EUR</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" disabled={!editPlanId}>
            <InputLabel id="vendor-edit-status">Status</InputLabel>
            <Select
              labelId="vendor-edit-status"
              label="Status"
              value={editPlanStatus}
              onChange={(e) => setEditPlanStatus(e.target.value as any)}
            >
              <MenuItem value="ACTIVE">ACTIVE</MenuItem>
              <MenuItem value="DISABLED">DISABLED</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditPlanOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={async () => {
              await updatePlan()
              setEditPlanOpen(false)
            }}
            disabled={loading || !editPlanId}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createSubscriptionOpen} onClose={() => setCreateSubscriptionOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create tenant subscription</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
          <FormControl size="small">
            <InputLabel id="vendor-sub-tenant">Tenant</InputLabel>
            <Select
              labelId="vendor-sub-tenant"
              label="Tenant"
              value={newSubTenantId}
              onChange={(e) => setNewSubTenantId(e.target.value)}
            >
              <MenuItem value="">-- select --</MenuItem>
              {tenants.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small">
            <InputLabel id="vendor-sub-plan">Plan</InputLabel>
            <Select
              labelId="vendor-sub-plan"
              label="Plan"
              value={newSubPlanId}
              onChange={(e) => setNewSubPlanId(e.target.value)}
            >
              <MenuItem value="">-- select --</MenuItem>
              {activePlanOptions.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.tokens} tokens, {p.cost} {p.costUnit}, valid for {p.validityAmount} {p.validityUnit}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateSubscriptionOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={async () => {
              await createSubscription()
              setCreateSubscriptionOpen(false)
            }}
            disabled={loading || !newSubTenantId || !newSubPlanId}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
