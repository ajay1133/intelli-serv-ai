import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AppBar,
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
import { v2ChangePassword, v2VendorLogin } from '../api/v2Auth'
import {
  v2VendorCreatePlan,
  v2VendorCreateSubscription,
  v2VendorGetMe,
  v2VendorListPlans,
  v2VendorListSubscriptions,
  v2VendorListTenants,
  v2VendorUpdateMe,
  v2VendorUpdatePlan,
  type V2TenantLite,
  type V2VendorPlan,
  type V2VendorSubscription,
} from '../api/v2Vendor'

type ValidityUnit = 'DAY' | 'MONTH' | 'YEAR'

type VendorTabKey = 'account' | 'tokens' | 'plans' | 'subscriptions' | 'password'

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
  const [accessToken, setAccessToken] = useState('')

  const [me, setMe] = useState<any>(null)
  const [plans, setPlans] = useState<V2VendorPlan[]>([])
  const [subs, setSubs] = useState<V2VendorSubscription[]>([])
  const [tenants, setTenants] = useState<V2TenantLite[]>([])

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
    const savedAccess = safeGetItem(STORAGE_VENDOR_ACCESS)
    if (savedAccess) setAccessToken(savedAccess)

    // Keep seeded defaults for convenience
    const savedEmail = safeGetItem('v2_vendor_email')
    const savedPw = safeGetItem('v2_vendor_password')
    setEmail(savedEmail || 'vendorA@example.com')
    setPassword(savedPw || 'TempPassword123!')
  }, [])

  const loggedIn = accessToken.trim().length > 0

  const activePlanOptions = useMemo(() => plans.filter((p) => p.status === 'ACTIVE'), [plans])

  async function refresh() {
    if (!loggedIn) return
    setError(null)
    setLoading(true)
    try {
      const [meResp, plansResp, subsResp, tenantsResp] = await Promise.all([
        v2VendorGetMe({ accessToken }),
        v2VendorListPlans({ accessToken }),
        v2VendorListSubscriptions({ accessToken }),
        v2VendorListTenants({ accessToken }),
      ])
      setMe(meResp.vendor)
      setPlans(plansResp.plans)
      setSubs(subsResp.subscriptions)
      setTenants(tenantsResp.tenants)

      setVendorTotalTokens(meResp.vendor ? String(meResp.vendor.totalTokens) : '')
    } catch (e) {
      setMe(null)
      setPlans([])
      setSubs([])
      setTenants([])
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!loggedIn) return
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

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
                <Typography variant="body2" color="error">
                  {error}
                </Typography>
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
            <Typography variant="body2" color="error" sx={{ mb: 2 }}>
              {error}
            </Typography>
          ) : null}

          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab value="account" label="Account" />
            <Tab value="tokens" label="Tokens" />
            <Tab value="plans" label="Plans" />
            <Tab value="subscriptions" label="Subscriptions" />
            <Tab value="password" label="Password" />
          </Tabs>

          <Box sx={{ height: 16 }} />

          {tab === 'account' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="h6">Vendor</Typography>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{me ? JSON.stringify(me, null, 2) : '-'}</pre>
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

              <Paper variant="outlined" sx={{ p: 2 }}>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(plans, null, 2)}</pre>
              </Paper>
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

              <Paper variant="outlined" sx={{ p: 2 }}>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(subs, null, 2)}</pre>
              </Paper>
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
                  {p.id.slice(0, 8)}… ({p.tokens} tokens, {p.cost} {p.costUnit}, {p.status})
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
                  {t.name} ({t.email})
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
