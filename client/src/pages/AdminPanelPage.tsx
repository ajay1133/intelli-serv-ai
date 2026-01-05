import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import { v2AdminLogin } from '../api/v2Auth'
import {
  v2AdminCreateAgent,
  v2AdminCreateConsumer,
  v2AdminCreateSubscription,
  v2AdminCreateTenant,
  v2AdminCreateVendor,
  v2AdminCreateVendorPlan,
  v2AdminDeleteAgent,
  v2AdminDeleteConsumer,
  v2AdminDeleteTenant,
  v2AdminDeleteVendor,
  v2AdminListAgents,
  v2AdminListConsumers,
  v2AdminListSubscriptions,
  v2AdminListTenants,
  v2AdminListUsageHistory,
  v2AdminListVendorMcpStats,
  v2AdminListVendorPlans,
  v2AdminListVendors,
  v2AdminOverview,
  type V2AdminAgent,
  type V2AdminConsumer,
  type V2AdminSubscription,
  type V2AdminTenant,
  type V2AdminUsageHistoryItem,
  type V2AdminVendorMcpStatsItem,
  type V2AdminVendor,
  type V2AdminVendorPlan,
} from '../api/v2Admin'
import styles from './AdminPanelPage.module.scss'

type AdminTabKey = 'dashboard' | 'vendors' | 'subscriptions' | 'plans' | 'tenants' | 'consumers' | 'agents' | 'transactions' | 'mcp-stats'

function toLocalDateValue(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function toLocalDatetimeValue(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(
    date.getMinutes(),
  )}`
}

export function AdminPanelPage() {
  const STORAGE_ADMIN_ACCESS = 'v2_admin_access_token'
  const STORAGE_ADMIN_REFRESH = 'v2_admin_refresh_token'

  const [tab, setTab] = useState<AdminTabKey>('dashboard')

  const [email, setEmail] = useState('admin@example.com')
  const [password, setPassword] = useState('TempPassword123!')
  const [accessToken, setAccessToken] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_ADMIN_ACCESS) ?? ''
    } catch {
      return ''
    }
  })

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [overview, setOverview] = useState<null | { counts: Record<string, number> }>(null)

  const [vendors, setVendors] = useState<V2AdminVendor[]>([])
  const [vendorsTotal, setVendorsTotal] = useState(0)
  const [vendorsPage, setVendorsPage] = useState(0)
  const [vendorsPageSize, setVendorsPageSize] = useState(25)

  const [tenants, setTenants] = useState<V2AdminTenant[]>([])
  const [tenantsTotal, setTenantsTotal] = useState(0)
  const [tenantsPage, setTenantsPage] = useState(0)
  const [tenantsPageSize, setTenantsPageSize] = useState(25)

  const [consumers, setConsumers] = useState<V2AdminConsumer[]>([])
  const [consumersTotal, setConsumersTotal] = useState(0)
  const [consumersPage, setConsumersPage] = useState(0)
  const [consumersPageSize, setConsumersPageSize] = useState(25)

  const [agents, setAgents] = useState<V2AdminAgent[]>([])
  const [agentsTotal, setAgentsTotal] = useState(0)
  const [agentsPage, setAgentsPage] = useState(0)
  const [agentsPageSize, setAgentsPageSize] = useState(25)

  const [subscriptions, setSubscriptions] = useState<V2AdminSubscription[]>([])
  const [subscriptionsTotal, setSubscriptionsTotal] = useState(0)
  const [subscriptionsPage, setSubscriptionsPage] = useState(0)
  const [subscriptionsPageSize, setSubscriptionsPageSize] = useState(25)
  const [subscriptionsVendor, setSubscriptionsVendor] = useState<V2AdminVendor | null>(null)
  const [subscriptionsFrom, setSubscriptionsFrom] = useState(() => toLocalDateValue(new Date(Date.now() - 24 * 60 * 60 * 1000)))
  const [subscriptionsTo, setSubscriptionsTo] = useState(() => toLocalDateValue(new Date()))

  const [vendorPlans, setVendorPlans] = useState<V2AdminVendorPlan[]>([])
  const [vendorPlansTotal, setVendorPlansTotal] = useState(0)
  const [vendorPlansPage, setVendorPlansPage] = useState(0)
  const [vendorPlansPageSize, setVendorPlansPageSize] = useState(25)
  const [vendorPlansVendor, setVendorPlansVendor] = useState<V2AdminVendor | null>(null)

  const [createVendorOpen, setCreateVendorOpen] = useState(false)
  const [vendorName, setVendorName] = useState('')
  const [vendorEmail, setVendorEmail] = useState('')
  const [vendorTotalTokens, setVendorTotalTokens] = useState<number>(100000)

  const [createTenantOpen, setCreateTenantOpen] = useState(false)
  const [tenantName, setTenantName] = useState('')
  const [tenantEmail, setTenantEmail] = useState('')
  const [tenantAccountType, setTenantAccountType] = useState<'INDIVIDUAL' | 'ORGANIZATION'>('INDIVIDUAL')
  const [tenantOrgName, setTenantOrgName] = useState('')
  const [tenantOrgAddress, setTenantOrgAddress] = useState('')

  const [createConsumerOpen, setCreateConsumerOpen] = useState(false)
  const [consumerTenant, setConsumerTenant] = useState<V2AdminTenant | null>(null)
  const [consumerName, setConsumerName] = useState('')
  const [consumerEmail, setConsumerEmail] = useState('')
  const [consumerTokensGranted, setConsumerTokensGranted] = useState<number>(10000)

  const [createAgentOpen, setCreateAgentOpen] = useState(false)
  const [agentTenant, setAgentTenant] = useState<V2AdminTenant | null>(null)
  const [agentName, setAgentName] = useState('')
  const [agentType, setAgentType] = useState<'CHATBOT' | 'VOICEBOT' | 'CHAT_VOICE_BOT'>('CHATBOT')
  const [agentSystemPrompt, setAgentSystemPrompt] = useState('You are a helpful assistant.')
  const [agentSubscriptionApiKeysCsv, setAgentSubscriptionApiKeysCsv] = useState('')

  const [createVendorPlanOpen, setCreateVendorPlanOpen] = useState(false)
  const [planVendor, setPlanVendor] = useState<V2AdminVendor | null>(null)
  const [planValidityAmount, setPlanValidityAmount] = useState<number>(1)
  const [planValidityUnit, setPlanValidityUnit] = useState<'DAY' | 'MONTH' | 'YEAR'>('MONTH')
  const [planTokens, setPlanTokens] = useState<number>(100000)
  const [planCost, setPlanCost] = useState<number>(10)
  const [planCostUnit, setPlanCostUnit] = useState<'USD' | 'EUR'>('USD')

  const [createSubscriptionOpen, setCreateSubscriptionOpen] = useState(false)
  const [subVendor, setSubVendor] = useState<V2AdminVendor | null>(null)
  const [subTenant, setSubTenant] = useState<V2AdminTenant | null>(null)
  const [subPlan, setSubPlan] = useState<V2AdminVendorPlan | null>(null)
  const [subPlans, setSubPlans] = useState<V2AdminVendorPlan[]>([])

  const [txTenant, setTxTenant] = useState<V2AdminTenant | null>(null)
  const [txVendor, setTxVendor] = useState<V2AdminVendor | null>(null)
  const [txConsumer, setTxConsumer] = useState<V2AdminConsumer | null>(null)
  const [txAgent, setTxAgent] = useState<V2AdminAgent | null>(null)
  const [txFrom, setTxFrom] = useState(() => toLocalDatetimeValue(new Date(Date.now() - 24 * 60 * 60 * 1000)))
  const [txTo, setTxTo] = useState(() => toLocalDatetimeValue(new Date()))
  const [txLimit, setTxLimit] = useState(50)
  const [txItems, setTxItems] = useState<V2AdminUsageHistoryItem[]>([])
  const [txNextCursor, setTxNextCursor] = useState<string | null>(null)

  const [mcpVendor, setMcpVendor] = useState<V2AdminVendor | null>(null)
  const [mcpFrom, setMcpFrom] = useState(() => '')
  const [mcpTo, setMcpTo] = useState(() => '')
  const [mcpPage, setMcpPage] = useState(0)
  const [mcpPageSize, setMcpPageSize] = useState(25)
  const [mcpTotal, setMcpTotal] = useState(0)
  const [mcpItems, setMcpItems] = useState<V2AdminVendorMcpStatsItem[]>([])
  const [txCursor, setTxCursor] = useState<string | null>(null)
  const [txCursorHistory, setTxCursorHistory] = useState<string[]>([])

  const [vendorOptions, setVendorOptions] = useState<V2AdminVendor[]>([])
  const [tenantOptions, setTenantOptions] = useState<V2AdminTenant[]>([])
  const [consumerOptions, setConsumerOptions] = useState<V2AdminConsumer[]>([])
  const [agentOptions, setAgentOptions] = useState<V2AdminAgent[]>([])

  const loggedIn = accessToken.trim().length > 0
  const hasSubscriptions = overview ? (overview.counts.subscriptions ?? 0) > 0 : true

  useEffect(() => {
    if (!loggedIn) return
    void loadOverview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'transactions') return
    if (hasSubscriptions) return
    setTab('dashboard')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, tab, hasSubscriptions])

  // accessToken is initialized from localStorage to avoid a logged-out flash on refresh.

  async function loadOverview() {
    if (!loggedIn) return
    const ov = await v2AdminOverview({ accessToken })
    setOverview(ov)
  }

  async function loadVendors(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? vendorsPage
    const pageSize = params?.pageSize ?? vendorsPageSize
    const resp = await v2AdminListVendors({ accessToken, page, pageSize })
    setVendors(resp.items)
    setVendorsTotal(resp.total)
  }

  async function loadTenants(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? tenantsPage
    const pageSize = params?.pageSize ?? tenantsPageSize
    const resp = await v2AdminListTenants({ accessToken, page, pageSize })
    setTenants(resp.items)
    setTenantsTotal(resp.total)
  }

  async function loadConsumers(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? consumersPage
    const pageSize = params?.pageSize ?? consumersPageSize
    const resp = await v2AdminListConsumers({ accessToken, page, pageSize })
    setConsumers(resp.items)
    setConsumersTotal(resp.total)
  }

  async function loadAgents(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? agentsPage
    const pageSize = params?.pageSize ?? agentsPageSize
    const resp = await v2AdminListAgents({ accessToken, page, pageSize })
    setAgents(resp.items)
    setAgentsTotal(resp.total)
  }

  async function loadSubscriptions(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? subscriptionsPage
    const pageSize = params?.pageSize ?? subscriptionsPageSize

    const fromIso = subscriptionsFrom ? new Date(subscriptionsFrom).toISOString() : undefined
    const toIso = subscriptionsTo ? new Date(subscriptionsTo).toISOString() : undefined
    const resp = await v2AdminListSubscriptions({
      accessToken,
      page,
      pageSize,
      vendorId: subscriptionsVendor?.id,
      from: fromIso,
      to: toIso,
    })
    setSubscriptions(resp.items)
    setSubscriptionsTotal(resp.total)
  }

  async function loadVendorPlans(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? vendorPlansPage
    const pageSize = params?.pageSize ?? vendorPlansPageSize
    const resp = await v2AdminListVendorPlans({
      accessToken,
      page,
      pageSize,
      vendorId: vendorPlansVendor?.id,
    })
    setVendorPlans(resp.items)
    setVendorPlansTotal(resp.total)
  }

  async function loadTxPage(params?: { cursor?: string | null }) {
    if (!loggedIn) return
    const resp = await v2AdminListUsageHistory({
      accessToken,
      limit: txLimit,
      cursor: params?.cursor ?? txCursor,
      from: txFrom ? new Date(txFrom).toISOString() : undefined,
      to: txTo ? new Date(txTo).toISOString() : undefined,
      tenantIds: txTenant ? [txTenant.id] : undefined,
      vendorIds: txVendor ? [txVendor.id] : undefined,
      consumerIds: txConsumer ? [txConsumer.id] : undefined,
      agentIds: txAgent ? [txAgent.id] : undefined,
    })
    setTxItems(resp.items)
    setTxNextCursor(resp.nextCursor)
  }

  async function loadMcpStats(params?: { page?: number; pageSize?: number }) {
    if (!loggedIn) return
    const page = params?.page ?? mcpPage
    const pageSize = params?.pageSize ?? mcpPageSize

    const resp = await v2AdminListVendorMcpStats({
      accessToken,
      page,
      pageSize,
      vendorId: mcpVendor?.id,
      from: mcpFrom ? new Date(mcpFrom).toISOString() : undefined,
      to: mcpTo ? new Date(mcpTo).toISOString() : undefined,
    })
    setMcpItems(resp.items)
    setMcpTotal(resp.total)
  }

  async function loadSelectOptions() {
    if (!loggedIn) return
    const [vs, ts, cs, as] = await Promise.all([
      v2AdminListVendors({ accessToken, page: 0, pageSize: 200 }),
      v2AdminListTenants({ accessToken, page: 0, pageSize: 200 }),
      v2AdminListConsumers({ accessToken, page: 0, pageSize: 200 }),
      v2AdminListAgents({ accessToken, page: 0, pageSize: 200 }),
    ])
    setVendorOptions(vs.items)
    setTenantOptions(ts.items)
    setConsumerOptions(cs.items)
    setAgentOptions(as.items)
  }

  async function refreshActiveTab() {
    setError(null)
    setBusy(true)
    try {
      if (tab === 'dashboard') await loadOverview()
      if (tab === 'vendors') await loadVendors()
      if (tab === 'subscriptions') {
        await loadSelectOptions()
        await loadSubscriptions()
      }
      if (tab === 'tenants') await loadTenants()
      if (tab === 'consumers') await loadConsumers()
      if (tab === 'agents') await loadAgents()
      if (tab === 'transactions') {
        await loadSelectOptions()
        await loadTxPage({ cursor: txCursor })
      }
      if (tab === 'mcp-stats') {
        await loadSelectOptions()
        await loadMcpStats({ page: mcpPage, pageSize: mcpPageSize })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!loggedIn) return
    void refreshActiveTab()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, tab])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'vendors') return
    void loadVendors()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorsPage, vendorsPageSize])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'subscriptions') return
    void loadSubscriptions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscriptionsPage, subscriptionsPageSize, subscriptionsVendor, subscriptionsFrom, subscriptionsTo])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'mcp-stats') return
    void loadMcpStats()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mcpPage, mcpPageSize, mcpVendor, mcpFrom, mcpTo])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'plans') return
    void loadVendorPlans()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorPlansPage, vendorPlansPageSize, vendorPlansVendor])

  function openVendorSubscriptions(vendor: V2AdminVendor) {
    setSubscriptionsVendor(vendor)
    setSubscriptionsPage(0)
    setTab('subscriptions')
  }

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'tenants') return
    void loadTenants()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantsPage, tenantsPageSize])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'consumers') return
    void loadConsumers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consumersPage, consumersPageSize])

  useEffect(() => {
    if (!loggedIn) return
    if (tab !== 'agents') return
    void loadAgents()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentsPage, agentsPageSize])

  async function login() {
    setBusy(true)
    setError(null)
    try {
      const tokens = await v2AdminLogin({ email: email.trim(), password })
      localStorage.setItem(STORAGE_ADMIN_ACCESS, tokens.accessToken)
      localStorage.setItem(STORAGE_ADMIN_REFRESH, tokens.refreshToken)
      setAccessToken(tokens.accessToken)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitCreateVendor() {
    setBusy(true)
    setError(null)
    try {
      const resp = await v2AdminCreateVendor({
        accessToken,
        name: vendorName.trim(),
        email: vendorEmail.trim(),
        totalTokens: vendorTotalTokens,
      })

      if (resp?.tempPassword) {
        window.alert(`Vendor created. Temporary password: ${resp.tempPassword}`)
      }

      setCreateVendorOpen(false)
      setVendorName('')
      setVendorEmail('')
      setVendorTotalTokens(100000)
      await loadOverview()
      await loadVendors({ page: 0 })
      setVendorsPage(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function disableVendor(vendorId: string) {
    setBusy(true)
    setError(null)
    try {
      await v2AdminDeleteVendor({ accessToken, vendorId })
      await loadOverview()
      await loadVendors()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitCreateTenant() {
    setBusy(true)
    setError(null)
    try {
      const resp = await v2AdminCreateTenant({
        accessToken,
        name: tenantName.trim(),
        email: tenantEmail.trim(),
        accountType: tenantAccountType,
        organizationName: tenantAccountType === 'ORGANIZATION' ? tenantOrgName.trim() : undefined,
        organizationAddress: tenantAccountType === 'ORGANIZATION' ? tenantOrgAddress.trim() : undefined,
      })

      if (resp?.tempPassword) {
        window.alert(`Tenant created. Temporary password: ${resp.tempPassword}`)
      }

      setCreateTenantOpen(false)
      setTenantName('')
      setTenantEmail('')
      setTenantAccountType('INDIVIDUAL')
      setTenantOrgName('')
      setTenantOrgAddress('')
      await loadOverview()
      await loadTenants({ page: 0 })
      setTenantsPage(0)
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function disableTenant(tenantId: string) {
    setBusy(true)
    setError(null)
    try {
      await v2AdminDeleteTenant({ accessToken, tenantId })
      await loadOverview()
      await loadTenants()
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitCreateConsumer() {
    if (!consumerTenant) return
    setBusy(true)
    setError(null)
    try {
      await v2AdminCreateConsumer({
        accessToken,
        tenantId: consumerTenant.id,
        name: consumerName.trim(),
        email: consumerEmail.trim(),
        tokensGranted: consumerTokensGranted,
      })
      setCreateConsumerOpen(false)
      setConsumerTenant(null)
      setConsumerName('')
      setConsumerEmail('')
      setConsumerTokensGranted(10000)
      await loadOverview()
      await loadConsumers({ page: 0 })
      setConsumersPage(0)
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function disableConsumer(consumerId: string) {
    setBusy(true)
    setError(null)
    try {
      await v2AdminDeleteConsumer({ accessToken, consumerId })
      await loadOverview()
      await loadConsumers()
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitCreateAgent() {
    if (!agentTenant) return
    setBusy(true)
    setError(null)
    try {
      const subscriptionApiKeys = agentSubscriptionApiKeysCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      if (subscriptionApiKeys.length === 0) {
        setError('At least one subscription API key is required.')
        return
      }

      await v2AdminCreateAgent({
        accessToken,
        tenantId: agentTenant.id,
        name: agentName.trim(),
        agentType,
        systemPrompt: agentSystemPrompt,
        subscriptionApiKeys,
      })

      setCreateAgentOpen(false)
      setAgentTenant(null)
      setAgentName('')
      setAgentType('CHATBOT')
      setAgentSystemPrompt('You are a helpful assistant.')
      setAgentSubscriptionApiKeysCsv('')
      await loadOverview()
      await loadAgents({ page: 0 })
      setAgentsPage(0)
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function disableAgent(agentId: string) {
    setBusy(true)
    setError(null)
    try {
      await v2AdminDeleteAgent({ accessToken, agentId })
      await loadOverview()
      await loadAgents()
      await loadSelectOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitCreateVendorPlan() {
    if (!planVendor) return
    setBusy(true)
    setError(null)
    try {
      await v2AdminCreateVendorPlan({
        accessToken,
        vendorId: planVendor.id,
        validityAmount: planValidityAmount,
        validityUnit: planValidityUnit,
        tokens: planTokens,
        cost: planCost,
        costUnit: planCostUnit,
      })
      setCreateVendorPlanOpen(false)
      setPlanVendor(null)
      setPlanValidityAmount(1)
      setPlanValidityUnit('MONTH')
      setPlanTokens(100000)
      setPlanCost(10)
      setPlanCostUnit('USD')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function openCreateSubscription() {
    setError(null)
    setSubVendor(null)
    setSubTenant(null)
    setSubPlan(null)
    setSubPlans([])
    await loadSelectOptions()
    setCreateSubscriptionOpen(true)
  }

  async function loadPlansForVendor(vendorId: string) {
    const resp = await v2AdminListVendorPlans({ accessToken, vendorId, page: 0, pageSize: 200 })
    setSubPlans(resp.items)
  }

  async function submitCreateSubscription() {
    if (!subVendor || !subTenant || !subPlan) return
    setBusy(true)
    setError(null)
    try {
      await v2AdminCreateSubscription({
        accessToken,
        vendorId: subVendor.id,
        tenantId: subTenant.id,
        planId: subPlan.id,
      })
      setCreateSubscriptionOpen(false)
      await loadOverview()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function applyTxFilters() {
    setTxCursor(null)
    setTxCursorHistory([])
    setBusy(true)
    setError(null)
    try {
      await loadTxPage({ cursor: null })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function nextTxPage() {
    if (!txNextCursor) return
    setBusy(true)
    setError(null)
    try {
      setTxCursorHistory((h) => [...h, txCursor ?? ''])
      setTxCursor(txNextCursor)
      await loadTxPage({ cursor: txNextCursor })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function prevTxPage() {
    if (!txCursorHistory.length) return
    setBusy(true)
    setError(null)
    try {
      const prev = txCursorHistory[txCursorHistory.length - 1]
      const nextHistory = txCursorHistory.slice(0, -1)
      setTxCursorHistory(nextHistory)
      const prevCursor = prev === '' ? null : prev
      setTxCursor(prevCursor)
      await loadTxPage({ cursor: prevCursor })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const vendorColumns: GridColDef<V2AdminVendor>[] = useMemo(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 160 },
      { field: 'email', headerName: 'Email', flex: 1, minWidth: 220 },
      {
        field: 'subscriptionCount',
        headerName: 'Subscriptions',
        width: 140,
        type: 'number',
        renderCell: (params) => (
          <Button size="small" onClick={() => openVendorSubscriptions(params.row)} disabled={busy}>
            {params.row.subscriptionCount ?? 0}
          </Button>
        ),
      },
      { field: 'totalTokens', headerName: 'Total', width: 120, type: 'number' },
      { field: 'remainingTokens', headerName: 'Remaining', width: 120, type: 'number' },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 140,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <IconButton
            size="small"
            color="error"
            onClick={() => void disableVendor(params.row.id)}
            disabled={busy}
            aria-label="Delete vendor"
            title="Delete"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [busy],
  )

  const subscriptionColumns: GridColDef<V2AdminSubscription>[] = useMemo(
    () => [
      {
        field: 'apiKey',
        headerName: 'Tenant API Key',
        flex: 1,
        minWidth: 260,
        valueGetter: (_value, row) => row.apiKey ?? '',
      },
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 190,
        valueGetter: (_value, row) => row.createdAt,
      },
      {
        field: 'vendor',
        headerName: 'Vendor',
        flex: 1,
        minWidth: 160,
        valueGetter: (_value, row) => row.vendor?.name ?? row.vendorId,
      },
      {
        field: 'tenant',
        headerName: 'Tenant',
        flex: 1,
        minWidth: 200,
        valueGetter: (_value, row) => row.tenant?.name ?? row.tenantId,
      },
      {
        field: 'plan',
        headerName: 'Plan',
        flex: 1,
        minWidth: 260,
        valueGetter: (_value, row) => {
          const p: any = row.plan
          if (!p) return row.planId
          return `${p.tokens} tokens / ${p.validityAmount} ${p.validityUnit} / ${p.cost} ${p.costUnit}`
        },
      },
    ],
    [],
  )

  const vendorPlanColumns: GridColDef<V2AdminVendorPlan>[] = useMemo(
    () => [
      {
        field: 'vendor',
        headerName: 'Vendor',
        flex: 1,
        minWidth: 180,
        valueGetter: (_value, row) => row.vendor?.name ?? row.vendorId,
      },
      { field: 'tokens', headerName: 'Tokens', width: 120, type: 'number' },
      {
        field: 'validity',
        headerName: 'Validity',
        width: 160,
        valueGetter: (_value, row) => `${row.validityAmount} ${row.validityUnit}`,
      },
      {
        field: 'cost',
        headerName: 'Cost',
        width: 140,
        valueGetter: (_value, row) => `${row.cost} ${row.costUnit}`,
      },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'createdAt',
        headerName: 'Created',
        width: 190,
        valueGetter: (_value, row) => row.createdAt,
      },
    ],
    [],
  )

  const tenantColumns: GridColDef<V2AdminTenant>[] = useMemo(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 160 },
      { field: 'email', headerName: 'Email', flex: 1, minWidth: 200 },
      { field: 'accountType', headerName: 'Type', width: 140 },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 140,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <IconButton
            size="small"
            color="error"
            onClick={() => void disableTenant(params.row.id)}
            disabled={busy}
            aria-label="Delete tenant"
            title="Delete"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [busy],
  )

  const consumerColumns: GridColDef<V2AdminConsumer>[] = useMemo(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 160 },
      { field: 'email', headerName: 'Email', flex: 1, minWidth: 220 },
      { field: 'apiKey', headerName: 'Consumer API Key', flex: 1, minWidth: 260 },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 140,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <IconButton
            size="small"
            color="error"
            onClick={() => void disableConsumer(params.row.id)}
            disabled={busy}
            aria-label="Delete consumer"
            title="Delete"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [busy],
  )

  const agentColumns: GridColDef<V2AdminAgent>[] = useMemo(
    () => [
      { field: 'name', headerName: 'Name', flex: 1, minWidth: 160 },
      {
        field: 'tenant',
        headerName: 'Tenant',
        flex: 1,
        minWidth: 220,
        valueGetter: (_value, row) => row.tenant?.name ?? row.tenantId,
      },
      { field: 'agentType', headerName: 'Type', width: 150 },
      { field: 'status', headerName: 'Status', width: 110 },
      {
        field: 'actions',
        headerName: 'Actions',
        width: 140,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <IconButton
            size="small"
            color="error"
            onClick={() => void disableAgent(params.row.id)}
            disabled={busy}
            aria-label="Delete agent"
            title="Delete"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [busy],
  )

  const txColumns: GridColDef<V2AdminUsageHistoryItem>[] = useMemo(
    () => [
      { field: 'createdAt', headerName: 'Created', width: 170 },
      { field: 'status', headerName: 'Status', width: 120 },
      { field: 'tenant', headerName: 'Tenant', flex: 1, minWidth: 180, valueGetter: (_v, r) => r.tenant?.name ?? '' },
      { field: 'vendor', headerName: 'Vendor', flex: 1, minWidth: 160, valueGetter: (_v, r) => r.vendor?.name ?? '' },
      { field: 'agent', headerName: 'Agent', flex: 1, minWidth: 160, valueGetter: (_v, r) => r.agent?.name ?? '' },
      { field: 'consumer', headerName: 'Consumer', flex: 1, minWidth: 160, valueGetter: (_v, r) => r.consumer?.name ?? '' },
      { field: 'vendorHttpStatus', headerName: 'HTTP', width: 90, type: 'number' },
      { field: 'latencyMs', headerName: 'Latency (ms)', width: 120, type: 'number' },
      { field: 'errorCode', headerName: 'Error code', width: 140 },
      { field: 'errorMessage', headerName: 'Error message', flex: 1, minWidth: 200 },
      { field: 'tokensUsed', headerName: 'Tokens', width: 110, type: 'number' },
      { field: 'incurredCost', headerName: 'Cost', width: 130 },
      { field: 'dataType', headerName: 'Type', width: 110 },
      { field: 'responseText', headerName: 'Response', flex: 2, minWidth: 260 },
    ],
    [],
  )

  const mcpColumns: GridColDef<V2AdminVendorMcpStatsItem>[] = useMemo(
    () => [
      { field: 'vendorName', headerName: 'Vendor', flex: 1, minWidth: 200 },
      { field: 'provider', headerName: 'Provider', width: 120 },
      { field: 'requests', headerName: 'Requests', width: 110, type: 'number' },
      {
        field: 'successPct',
        headerName: 'Success %',
        width: 120,
        valueGetter: (_v, r) => (typeof r.successPct === 'number' ? r.successPct : 0),
        renderCell: (p) => <>{typeof p.value === 'number' ? `${p.value.toFixed(1)}%` : ''}</>,
      },
      {
        field: 'timedOutPct',
        headerName: 'Timed out %',
        width: 130,
        valueGetter: (_v, r) => (typeof r.timedOutPct === 'number' ? r.timedOutPct : 0),
        renderCell: (p) => <>{typeof p.value === 'number' ? `${p.value.toFixed(1)}%` : ''}</>,
      },
      { field: 'avgLatencyMs', headerName: 'Avg latency (ms)', width: 140, type: 'number' },
      { field: 'lastResponseAt', headerName: 'Last response', width: 180 },
      { field: 'lastStatus', headerName: 'Last status', width: 120 },
      { field: 'lastVendorHttpStatus', headerName: 'Last HTTP', width: 110, type: 'number' },
      { field: 'lastLatencyMs', headerName: 'Last latency', width: 130, type: 'number' },
      { field: 'lastErrorCode', headerName: 'Last error', width: 140 },
      { field: 'lastResponseText', headerName: 'Last response text', flex: 2, minWidth: 260 },
    ],
    [],
  )

  if (!loggedIn) {
    return (
      <div className={styles.page}>
        <div className={styles.content}>
          <Paper className={styles.card} elevation={1}>
            <Box p={3}>
              <Typography variant="h5">Login</Typography>
              <div className={styles.toolbarSpacer} />

              <div className={styles.grid}>
                <div className={styles.gridItem6}>
                  <TextField
                    fullWidth
                    label="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                    autoComplete="email"
                  />
                </div>
                <div className={styles.gridItem6}>
                  <TextField
                    fullWidth
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    autoComplete="current-password"
                  />
                </div>
                <div className={styles.gridItem12}>
                  <Button variant="contained" onClick={() => void login()} disabled={busy || !email.trim() || !password}>
                    Login
                  </Button>
                </div>
              </div>

              {error ? (
                <Box mt={2}>
                  <Typography color="error">{error}</Typography>
                </Box>
              ) : null}
            </Box>
          </Paper>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <Box px={3}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v as AdminTabKey)}>
          <Tab value="dashboard" label="Dashboard" />
          <Tab value="vendors" label="Vendors" />
          <Tab value="subscriptions" label="Subscriptions" />
          <Tab value="plans" label="Subscription Plans" />
          <Tab value="tenants" label="Tenants" />
          <Tab value="consumers" label="Consumers" />
          <Tab value="agents" label="AI Agents" />
          {hasSubscriptions ? <Tab value="transactions" label="Transactions" /> : null}
          {hasSubscriptions ? <Tab value="mcp-stats" label="Mocked MCP servers" /> : null}
        </Tabs>
      </Box>

      <div className={styles.content}>
        <Paper className={styles.card} elevation={1}>
          <Box p={3}>
            {error ? (
              <Box mb={2}>
                <Alert severity="error">{error}</Alert>
              </Box>
            ) : null}
            {tab === 'dashboard' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Dashboard</Typography>
                </div>
                <div className={styles.toolbarSpacer} />
                <div className={styles.grid}>
                  {Object.entries(overview?.counts ?? {}).map(([k, v]) => (
                    <Paper key={k} className={styles.gridItem6} elevation={0} variant="outlined">
                      <Box p={2}>
                        <Typography variant="subtitle2" color="text.secondary">
                          {k}
                        </Typography>
                        <Typography variant="h4">{v}</Typography>
                      </Box>
                    </Paper>
                  ))}
                </div>
              </>
            ) : null}

            {tab === 'vendors' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Vendors</Typography>
                  <div className={styles.tabHeaderActions}>
                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateVendorOpen(true)} disabled={busy}>
                      Create Vendor
                    </Button>
                  </div>
                </div>
                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={vendors}
                    columns={vendorColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={vendorsTotal}
                    paginationModel={{ page: vendorsPage, pageSize: vendorsPageSize }}
                    onPaginationModelChange={(m) => {
                      setVendorsPage(m.page)
                      setVendorsPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'subscriptions' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Subscriptions</Typography>
                  <div className={styles.tabHeaderActions}>
                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => void openCreateSubscription()} disabled={busy}>
                      Create Subscription
                    </Button>
                  </div>
                </div>

                <div className={styles.filtersGrid}>
                  <Autocomplete
                    options={vendorOptions}
                    value={subscriptionsVendor}
                    onChange={(_e, v) => {
                      setSubscriptionsVendor(v)
                      setSubscriptionsPage(0)
                    }}
                    getOptionLabel={(o) => o.name}
                    isOptionEqualToValue={(a, b) => a.id === b.id}
                    renderInput={(params) => <TextField {...params} label="Vendor" size="small" fullWidth />}
                    disabled={busy}
                  />

                  <TextField
                    label="From"
                    type="date"
                    size="small"
                    fullWidth
                    value={subscriptionsFrom}
                    onChange={(e) => {
                      setSubscriptionsFrom(e.target.value)
                      setSubscriptionsPage(0)
                    }}
                    InputLabelProps={{ shrink: true }}
                    disabled={busy}
                  />

                  <TextField
                    label="To"
                    type="date"
                    size="small"
                    fullWidth
                    value={subscriptionsTo}
                    onChange={(e) => {
                      setSubscriptionsTo(e.target.value)
                      setSubscriptionsPage(0)
                    }}
                    InputLabelProps={{ shrink: true }}
                    disabled={busy}
                  />

                  <div />
                </div>

                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={subscriptions}
                    columns={subscriptionColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={subscriptionsTotal}
                    paginationModel={{ page: subscriptionsPage, pageSize: subscriptionsPageSize }}
                    onPaginationModelChange={(m) => {
                      setSubscriptionsPage(m.page)
                      setSubscriptionsPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'plans' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Subscription Plans</Typography>
                  <div className={styles.tabHeaderActions}>
                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateVendorPlanOpen(true)} disabled={busy}>
                      Create Plan
                    </Button>
                  </div>
                </div>

                <div className={styles.filtersGrid}>
                  <Autocomplete
                    options={vendorOptions}
                    value={vendorPlansVendor}
                    onChange={(_e, v) => {
                      setVendorPlansVendor(v)
                      setVendorPlansPage(0)
                    }}
                    getOptionLabel={(o) => o.name}
                    isOptionEqualToValue={(a, b) => a.id === b.id}
                    renderInput={(params) => <TextField {...params} label="Vendor" size="small" fullWidth />}
                    disabled={busy}
                  />
                  <div />
                  <div />
                  <div />
                </div>

                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={vendorPlans}
                    columns={vendorPlanColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={vendorPlansTotal}
                    paginationModel={{ page: vendorPlansPage, pageSize: vendorPlansPageSize }}
                    onPaginationModelChange={(m) => {
                      setVendorPlansPage(m.page)
                      setVendorPlansPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'tenants' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Tenants</Typography>
                  <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateTenantOpen(true)} disabled={busy}>
                    Create Tenant
                  </Button>
                </div>
                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={tenants}
                    columns={tenantColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={tenantsTotal}
                    paginationModel={{ page: tenantsPage, pageSize: tenantsPageSize }}
                    onPaginationModelChange={(m) => {
                      setTenantsPage(m.page)
                      setTenantsPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'consumers' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Consumers</Typography>
                  <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateConsumerOpen(true)} disabled={busy}>
                    Create Consumer
                  </Button>
                </div>
                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={consumers}
                    columns={consumerColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={consumersTotal}
                    paginationModel={{ page: consumersPage, pageSize: consumersPageSize }}
                    onPaginationModelChange={(m) => {
                      setConsumersPage(m.page)
                      setConsumersPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'agents' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">AI Agents</Typography>
                  <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateAgentOpen(true)} disabled={busy}>
                    Create Agent
                  </Button>
                </div>
                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={agents}
                    columns={agentColumns}
                    getRowId={(r) => r.id}
                    paginationMode="server"
                    rowCount={agentsTotal}
                    paginationModel={{ page: agentsPage, pageSize: agentsPageSize }}
                    onPaginationModelChange={(m) => {
                      setAgentsPage(m.page)
                      setAgentsPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'transactions' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Transactions</Typography>
                  <div className={styles.tabHeaderActions}>
                    <Button variant="outlined" onClick={() => void prevTxPage()} disabled={busy || txCursorHistory.length === 0}>
                      Prev
                    </Button>
                    <Button variant="outlined" onClick={() => void nextTxPage()} disabled={busy || !txNextCursor}>
                      Next
                    </Button>
                  </div>
                </div>

                <div className={styles.filtersGrid}>
                  <Autocomplete
                    options={tenantOptions}
                    value={txTenant}
                    onChange={(_e, v) => setTxTenant(v)}
                    getOptionLabel={(o) => o.name}
                    renderInput={(params) => <TextField {...params} label="Tenant" size="small" fullWidth />}
                    disabled={busy}
                  />
                  <Autocomplete
                    options={vendorOptions}
                    value={txVendor}
                    onChange={(_e, v) => setTxVendor(v)}
                    getOptionLabel={(o) => o.name}
                    renderInput={(params) => <TextField {...params} label="Vendor" size="small" fullWidth />}
                    disabled={busy}
                  />
                  <Autocomplete
                    options={agentOptions}
                    value={txAgent}
                    onChange={(_e, v) => setTxAgent(v)}
                    getOptionLabel={(o) => o.name}
                    renderInput={(params) => <TextField {...params} label="Agent" size="small" fullWidth />}
                    disabled={busy}
                  />
                  <Autocomplete
                    options={consumerOptions}
                    value={txConsumer}
                    onChange={(_e, v) => setTxConsumer(v)}
                    getOptionLabel={(o) => o.name}
                    renderInput={(params) => <TextField {...params} label="Consumer" size="small" fullWidth />}
                    disabled={busy}
                  />

                  <TextField
                    label="From"
                    type="datetime-local"
                    size="small"
                    fullWidth
                    value={txFrom}
                    onChange={(e) => setTxFrom(e.target.value)}
                    disabled={busy}
                    InputLabelProps={{ shrink: true }}
                  />
                  <TextField
                    label="To"
                    type="datetime-local"
                    size="small"
                    fullWidth
                    value={txTo}
                    onChange={(e) => setTxTo(e.target.value)}
                    disabled={busy}
                    InputLabelProps={{ shrink: true }}
                  />
                  <TextField
                    label="Page size"
                    type="number"
                    size="small"
                    fullWidth
                    value={txLimit}
                    onChange={(e) => setTxLimit(Number(e.target.value))}
                    disabled={busy}
                  />
                  <Button variant="contained" onClick={() => void applyTxFilters()} disabled={busy}>
                    Apply
                  </Button>
                </div>

                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={txItems}
                    columns={txColumns}
                    getRowId={(r) => r.id}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

            {tab === 'mcp-stats' ? (
              <>
                <div className={styles.tabHeader}>
                  <Typography variant="h5">Mocked vendor MCP servers</Typography>
                </div>

                <div className={styles.filtersGrid}>
                  <Autocomplete
                    options={vendorOptions}
                    value={mcpVendor}
                    onChange={(_e, v) => {
                      setMcpVendor(v)
                      setMcpPage(0)
                    }}
                    getOptionLabel={(o) => o.name}
                    renderInput={(params) => <TextField {...params} label="Vendor" size="small" fullWidth />}
                    disabled={busy}
                  />

                  <TextField
                    label="From"
                    type="datetime-local"
                    size="small"
                    fullWidth
                    value={mcpFrom}
                    onChange={(e) => {
                      setMcpFrom(e.target.value)
                      setMcpPage(0)
                    }}
                    disabled={busy}
                    InputLabelProps={{ shrink: true }}
                  />

                  <TextField
                    label="To"
                    type="datetime-local"
                    size="small"
                    fullWidth
                    value={mcpTo}
                    onChange={(e) => {
                      setMcpTo(e.target.value)
                      setMcpPage(0)
                    }}
                    disabled={busy}
                    InputLabelProps={{ shrink: true }}
                  />

                  <div />
                </div>

                <div className={styles.tableWrap}>
                  <DataGrid
                    rows={mcpItems}
                    columns={mcpColumns}
                    getRowId={(r) => r.vendorId}
                    paginationMode="server"
                    rowCount={mcpTotal}
                    paginationModel={{ page: mcpPage, pageSize: mcpPageSize }}
                    onPaginationModelChange={(m) => {
                      setMcpPage(m.page)
                      setMcpPageSize(m.pageSize)
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    disableRowSelectionOnClick
                    loading={busy}
                  />
                </div>
              </>
            ) : null}

          </Box>
        </Paper>
      </div>

      <Dialog open={createVendorOpen} onClose={() => setCreateVendorOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Vendor</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Email" value={vendorEmail} onChange={(e) => setVendorEmail(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField
                fullWidth
                label="Total tokens"
                type="number"
                value={vendorTotalTokens}
                onChange={(e) => setVendorTotalTokens(Number(e.target.value))}
                disabled={busy}
              />
            </div>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateVendorOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={() => void submitCreateVendor()} disabled={busy || !vendorName.trim() || !vendorEmail.trim()}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createTenantOpen} onClose={() => setCreateTenantOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Tenant</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Name" value={tenantName} onChange={(e) => setTenantName(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Email" value={tenantEmail} onChange={(e) => setTenantEmail(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <FormControl fullWidth>
                <InputLabel id="tenant-account-type">Account type</InputLabel>
                <Select
                  labelId="tenant-account-type"
                  label="Account type"
                  value={tenantAccountType}
                  onChange={(e) => setTenantAccountType(e.target.value as any)}
                  disabled={busy}
                >
                  <MenuItem value="INDIVIDUAL">INDIVIDUAL</MenuItem>
                  <MenuItem value="ORGANIZATION">ORGANIZATION</MenuItem>
                </Select>
              </FormControl>
            </div>
            {tenantAccountType === 'ORGANIZATION' ? (
              <>
                <div className={styles.gridItem6}>
                  <TextField
                    fullWidth
                    label="Organization name"
                    value={tenantOrgName}
                    onChange={(e) => setTenantOrgName(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className={styles.gridItem12}>
                  <TextField
                    fullWidth
                    label="Organization address"
                    value={tenantOrgAddress}
                    onChange={(e) => setTenantOrgAddress(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </>
            ) : null}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateTenantOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void submitCreateTenant()}
            disabled={busy || !tenantName.trim() || !tenantEmail.trim() || (tenantAccountType === 'ORGANIZATION' && (!tenantOrgName.trim() || !tenantOrgAddress.trim()))}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createConsumerOpen} onClose={() => setCreateConsumerOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Consumer</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={tenantOptions}
                value={consumerTenant}
                onChange={(_e, v) => setConsumerTenant(v)}
                getOptionLabel={(o) => o.name}
                renderInput={(params) => <TextField {...params} label="Tenant" />}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Name" value={consumerName} onChange={(e) => setConsumerName(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Email" value={consumerEmail} onChange={(e) => setConsumerEmail(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField
                fullWidth
                label="Tokens granted"
                type="number"
                value={consumerTokensGranted}
                onChange={(e) => setConsumerTokensGranted(Number(e.target.value))}
                disabled={busy}
              />
            </div>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateConsumerOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void submitCreateConsumer()}
            disabled={busy || !consumerTenant || !consumerName.trim() || !consumerEmail.trim()}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createAgentOpen} onClose={() => setCreateAgentOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Agent</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={tenantOptions}
                value={agentTenant}
                onChange={(_e, v) => setAgentTenant(v)}
                getOptionLabel={(o) => o.name}
                renderInput={(params) => <TextField {...params} label="Tenant" />}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Name" value={agentName} onChange={(e) => setAgentName(e.target.value)} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <FormControl fullWidth>
                <InputLabel id="agent-type">Agent type</InputLabel>
                <Select labelId="agent-type" label="Agent type" value={agentType} onChange={(e) => setAgentType(e.target.value as any)} disabled={busy}>
                  <MenuItem value="CHATBOT">CHATBOT</MenuItem>
                  <MenuItem value="VOICEBOT">VOICEBOT</MenuItem>
                  <MenuItem value="CHAT_VOICE_BOT">CHAT_VOICE_BOT</MenuItem>
                </Select>
              </FormControl>
            </div>
            <div className={styles.gridItem12}>
              <TextField
                fullWidth
                label="System prompt"
                value={agentSystemPrompt}
                onChange={(e) => setAgentSystemPrompt(e.target.value)}
                disabled={busy}
                multiline
                minRows={3}
              />
            </div>
            <div className={styles.gridItem12}>
              <TextField
                fullWidth
                label="Subscription API keys (required CSV)"
                value={agentSubscriptionApiKeysCsv}
                onChange={(e) => setAgentSubscriptionApiKeysCsv(e.target.value)}
                disabled={busy}
              />
            </div>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateAgentOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void submitCreateAgent()}
            disabled={busy || !agentTenant || !agentName.trim() || !agentSystemPrompt.trim() || !agentSubscriptionApiKeysCsv.trim()}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createVendorPlanOpen} onClose={() => setCreateVendorPlanOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Vendor Plan</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={vendorOptions}
                value={planVendor}
                onChange={(_e, v) => setPlanVendor(v)}
                getOptionLabel={(o) => o.name}
                renderInput={(params) => <TextField {...params} label="Vendor" />}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem6}>
              <TextField
                fullWidth
                label="Validity amount"
                type="number"
                value={planValidityAmount}
                onChange={(e) => setPlanValidityAmount(Number(e.target.value))}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem6}>
              <FormControl fullWidth>
                <InputLabel id="plan-validity-unit">Validity unit</InputLabel>
                <Select
                  labelId="plan-validity-unit"
                  label="Validity unit"
                  value={planValidityUnit}
                  onChange={(e) => setPlanValidityUnit(e.target.value as any)}
                  disabled={busy}
                >
                  <MenuItem value="DAY">DAY</MenuItem>
                  <MenuItem value="MONTH">MONTH</MenuItem>
                  <MenuItem value="YEAR">YEAR</MenuItem>
                </Select>
              </FormControl>
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Tokens" type="number" value={planTokens} onChange={(e) => setPlanTokens(Number(e.target.value))} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <TextField fullWidth label="Cost" type="number" value={planCost} onChange={(e) => setPlanCost(Number(e.target.value))} disabled={busy} />
            </div>
            <div className={styles.gridItem6}>
              <FormControl fullWidth>
                <InputLabel id="plan-cost-unit">Cost unit</InputLabel>
                <Select labelId="plan-cost-unit" label="Cost unit" value={planCostUnit} onChange={(e) => setPlanCostUnit(e.target.value as any)} disabled={busy}>
                  <MenuItem value="USD">USD</MenuItem>
                  <MenuItem value="EUR">EUR</MenuItem>
                </Select>
              </FormControl>
            </div>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateVendorPlanOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={() => void submitCreateVendorPlan()} disabled={busy || !planVendor}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createSubscriptionOpen} onClose={() => setCreateSubscriptionOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Subscription</DialogTitle>
        <DialogContent>
          <Box pt={1} className={styles.grid}>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={vendorOptions}
                value={subVendor}
                onChange={(_e, v) => {
                  setSubVendor(v)
                  setSubPlan(null)
                  setSubPlans([])
                  if (v) void loadPlansForVendor(v.id)
                }}
                getOptionLabel={(o) => o.name}
                renderInput={(params) => <TextField {...params} label="Vendor" />}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={tenantOptions}
                value={subTenant}
                onChange={(_e, v) => setSubTenant(v)}
                getOptionLabel={(o) => o.name}
                renderInput={(params) => <TextField {...params} label="Tenant" />}
                disabled={busy}
              />
            </div>
            <div className={styles.gridItem12}>
              <Autocomplete
                options={subPlans}
                value={subPlan}
                onChange={(_e, v) => setSubPlan(v)}
                getOptionLabel={(o) => `${o.tokens} tokens / ${o.validityAmount} ${o.validityUnit} / ${o.cost} ${o.costUnit}`}
                renderInput={(params) => <TextField {...params} label="Plan" />}
                disabled={busy || !subVendor}
              />
            </div>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateSubscriptionOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={() => void submitCreateSubscription()} disabled={busy || !subVendor || !subTenant || !subPlan}>
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  )
}
