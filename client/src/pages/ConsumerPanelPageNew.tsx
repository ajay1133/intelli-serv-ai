import { useEffect, useMemo, useRef, useState } from 'react'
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
import EditIcon from '@mui/icons-material/Edit'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import {
  v2ConsumerEnqueueRequest,
  v2ConsumerGetRequest,
  v2ConsumerListAgents,
  v2ConsumerListUsageHistory,
  v2UploadsPresign,
  type V2ConsumerAgent,
  type V2ConsumerUsageHistoryItem,
} from '../api/v2Consumer'
import styles from './ConsumerPanelPage.module.scss'

type ConsumerTabKey = 'try' | 'transactions'

type SelectOption = { id: string; label: string }

type SubscriptionOption = { apiKey: string; label: string; disabled: boolean }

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

export function ConsumerPanelPageNew() {
  const STORAGE_TENANT_SUB_KEY = 'v2_consumer_tenant_sub_key'
  const STORAGE_CONSUMER_KEY = 'v2_consumer_api_key'

  const MAX_PROMPT_CHARS = 250
  const MAX_VOICE_SECONDS = 120

  const [tab, setTab] = useState<ConsumerTabKey>('try')

  const [tenantApiKey, setTenantApiKey] = useState(() => safeGetItem(STORAGE_TENANT_SUB_KEY) ?? '')
  const [consumerApiKey, setConsumerApiKey] = useState(() => safeGetItem(STORAGE_CONSUMER_KEY) ?? '')

  const [agents, setAgents] = useState<V2ConsumerAgent[]>([])
  const [agentsLoading, setAgentsLoading] = useState(false)

  const [selectedAgentId, setSelectedAgentId] = useState<string>('')
  const selectedAgent = useMemo(() => agents.find((a) => a.id === selectedAgentId) ?? null, [agents, selectedAgentId])

  const [selectedSubscriptionApiKey, setSelectedSubscriptionApiKey] = useState<string>('')

  const [prompt, setPrompt] = useState('')

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioSeconds, setAudioSeconds] = useState(0)
  const [isRecording, setIsRecording] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const recordingTimerRef = useRef<number | null>(null)
  const recordingStopTimeoutRef = useRef<number | null>(null)
  const recordingStartMsRef = useRef<number | null>(null)

  const [requestId, setRequestId] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [resultText, setResultText] = useState<string | null>(null)
  const [resultTokens, setResultTokens] = useState<number | null>(null)
  const [resultCost, setResultCost] = useState<string | null>(null)
  const [resultCostUnit, setResultCostUnit] = useState<'USD' | 'EUR' | null>(null)

  const [lastEnqueuedTenantApiKey, setLastEnqueuedTenantApiKey] = useState<string | null>(null)
  const [failuresByTenantApiKey, setFailuresByTenantApiKey] = useState<Record<string, number>>({})
  const failureRecordedForRequestIdRef = useRef<string | null>(null)

  const [usageFrom, setUsageFrom] = useState(() => toLocalDatetimeValue(new Date(Date.now() - 24 * 60 * 60 * 1000)))
  const [usageTo, setUsageTo] = useState(() => toLocalDatetimeValue(new Date()))
  const [usageAgents, setUsageAgents] = useState<SelectOption[]>([])
  const [usageItems, setUsageItems] = useState<V2ConsumerUsageHistoryItem[]>([])
  const [usageNextCursor, setUsageNextCursor] = useState<string | null>(null)
  const [usageLoading, setUsageLoading] = useState(false)

  const [error, setError] = useState<string | null>(null)

  const [editKeysOpen, setEditKeysOpen] = useState(false)
  const [editTenantApiKey, setEditTenantApiKey] = useState('')
  const [editConsumerApiKey, setEditConsumerApiKey] = useState('')

  const loggedIn = tenantApiKey.trim().length > 0 && consumerApiKey.trim().length > 0

  async function loadAgents() {
    if (!tenantApiKey || !consumerApiKey) return
    setError(null)
    setAgentsLoading(true)
    try {
      const resp = await v2ConsumerListAgents({ tenantApiKey, consumerApiKey })
      setAgents(resp.agents)
      if (resp.agents.length > 0 && !selectedAgentId) {
        setSelectedAgentId(resp.agents[0]!.id)
      }
    } catch (e) {
      setAgents([])
      setSelectedAgentId('')
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setAgentsLoading(false)
    }
  }

  useEffect(() => {
    // Reset per-vendor failure counters when the prompt changes.
    setFailuresByTenantApiKey({})
    failureRecordedForRequestIdRef.current = null
  }, [prompt])

  const subscriptionOptions = useMemo<SubscriptionOption[]>(() => {
    const keys = selectedAgent?.subscriptionKeys ?? []
    const options = keys
      .map((k) => {
        const apiKey = k.subscription.apiKey
        const vendor = k.subscription.vendor
        const failureCount = failuresByTenantApiKey[apiKey] ?? 0
        const disabled = failureCount >= 2
        const label = `${vendor.name}${failureCount > 0 ? ` — failed ${failureCount}/2` : ''}`
        return { apiKey, label, disabled }
      })
      .sort((a, b) => a.label.localeCompare(b.label))

    return options
  }, [selectedAgent, failuresByTenantApiKey])

  useEffect(() => {
    if (!selectedAgent) {
      setSelectedSubscriptionApiKey('')
      return
    }

    const first = subscriptionOptions[0]?.apiKey ?? ''
    setSelectedSubscriptionApiKey((prev) => {
      if (prev && subscriptionOptions.some((o) => o.apiKey === prev)) return prev
      return first
    })
  }, [selectedAgent, subscriptionOptions])

  useEffect(() => {
    if (!tenantApiKey || !consumerApiKey) return
    void loadAgents()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantApiKey, consumerApiKey])

  useEffect(() => {
    if (!requestId) return
    if (!consumerApiKey) return
    if (status === 'COMPLETED' || status === 'FAILED') return

    const t = window.setInterval(async () => {
      try {
        const resp = await v2ConsumerGetRequest({ consumerApiKey, requestId })
        setStatus(resp.status)
        if (resp.status === 'COMPLETED' || resp.status === 'FAILED') {
          setResultText(resp.result?.responseText ?? null)
          setResultTokens(resp.result?.tokensUsed ?? null)
          setResultCost(resp.result?.incurredCost ?? null)
          setResultCostUnit(resp.result?.incurredCostUnit ?? null)
        }

        if (resp.status === 'FAILED') {
          // Only record one failure per request.
          if (failureRecordedForRequestIdRef.current !== requestId) {
            failureRecordedForRequestIdRef.current = requestId
            if (lastEnqueuedTenantApiKey) {
              setFailuresByTenantApiKey((prev) => ({
                ...prev,
                [lastEnqueuedTenantApiKey]: (prev[lastEnqueuedTenantApiKey] ?? 0) + 1,
              }))
            }
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
    }, 1000)

    return () => window.clearInterval(t)
  }, [consumerApiKey, requestId, status, lastEnqueuedTenantApiKey])

  function login() {
    const t = tenantApiKey.trim()
    const c = consumerApiKey.trim()
    if (!t || !c) return
    safeSetItem(STORAGE_TENANT_SUB_KEY, t)
    safeSetItem(STORAGE_CONSUMER_KEY, c)
    setTenantApiKey(t)
    setConsumerApiKey(c)
    setError(null)
  }

  function openEditKeys() {
    setEditTenantApiKey(tenantApiKey)
    setEditConsumerApiKey(consumerApiKey)
    setEditKeysOpen(true)
  }

  function saveEditedKeys() {
    const t = editTenantApiKey.trim()
    const c = editConsumerApiKey.trim()
    if (!t || !c) return
    safeSetItem(STORAGE_TENANT_SUB_KEY, t)
    safeSetItem(STORAGE_CONSUMER_KEY, c)
    setTenantApiKey(t)
    setConsumerApiKey(c)
    setEditKeysOpen(false)
    setError(null)
    setAgents([])
    setSelectedAgentId('')
    setUsageItems([])
    setUsageNextCursor(null)
    setRequestId(null)
    setStatus(null)
    setResultText(null)
    setResultTokens(null)
    setResultCost(null)
    setResultCostUnit(null)
  }

  function cleanupRecordingTimers() {
    if (recordingTimerRef.current != null) {
      window.clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }
    if (recordingStopTimeoutRef.current != null) {
      window.clearTimeout(recordingStopTimeoutRef.current)
      recordingStopTimeoutRef.current = null
    }
  }

  function stopMediaStream() {
    const stream = mediaStreamRef.current
    if (stream) {
      for (const track of stream.getTracks()) track.stop()
    }
    mediaStreamRef.current = null
  }

  async function startRecording() {
    setError(null)
    setAudioBlob(null)
    setAudioSeconds(0)

    if (isRecording) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Audio recording is not supported in this browser')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream

      const recorder = new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      const chunks: BlobPart[] = []
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) chunks.push(evt.data)
      }

      recorder.onstop = () => {
        cleanupRecordingTimers()
        setIsRecording(false)
        const startedAt = recordingStartMsRef.current
        recordingStartMsRef.current = null

        const elapsedSeconds = startedAt ? Math.min(MAX_VOICE_SECONDS, Math.ceil((Date.now() - startedAt) / 1000)) : 0
        setAudioSeconds(elapsedSeconds)

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        setAudioBlob(blob)

        stopMediaStream()
      }

      recordingStartMsRef.current = Date.now()
      setIsRecording(true)
      recorder.start()

      recordingTimerRef.current = window.setInterval(() => {
        const startedAt = recordingStartMsRef.current
        if (!startedAt) return
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)
        setAudioSeconds(Math.min(MAX_VOICE_SECONDS, elapsed))
      }, 250)

      recordingStopTimeoutRef.current = window.setTimeout(() => {
        void stopRecording(true)
      }, MAX_VOICE_SECONDS * 1000)
    } catch (e) {
      cleanupRecordingTimers()
      stopMediaStream()
      setIsRecording(false)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function stopRecording(reachedLimit = false) {
    if (!isRecording) return
    try {
      if (reachedLimit) {
        setError(`Voice message max length is ${MAX_VOICE_SECONDS} seconds`)
      }
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      cleanupRecordingTimers()
      stopMediaStream()
      setIsRecording(false)
    }
  }

  function clearRecording() {
    cleanupRecordingTimers()
    try {
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
    } catch {
      // ignore
    }
    stopMediaStream()
    mediaRecorderRef.current = null
    recordingStartMsRef.current = null
    setIsRecording(false)
    setAudioBlob(null)
    setAudioSeconds(0)
  }

  async function enqueue() {
    if (!tenantApiKey || !consumerApiKey) return
    if (!selectedAgentId) return

    const isVoiceAgent = selectedAgent?.agentType === 'VOICEBOT' || selectedAgent?.agentType === 'CHAT_VOICE_BOT'
    const effectivePrompt = (prompt.trim() || (isVoiceAgent ? 'Voice message' : '')).trim()
    if (!effectivePrompt) return

    if (effectivePrompt.length > MAX_PROMPT_CHARS) {
      setError(`Prompt must be at most ${MAX_PROMPT_CHARS} characters`)
      return
    }

    const effectiveTenantApiKey = (selectedSubscriptionApiKey || tenantApiKey).trim()
    if (!effectiveTenantApiKey) return

    if ((failuresByTenantApiKey[effectiveTenantApiKey] ?? 0) >= 2) {
      setError('Selected vendor is disabled after 2 failures for this prompt. Change the prompt or pick another vendor.')
      return
    }

    setError(null)
    setResultText(null)
    setResultTokens(null)
    setResultCost(null)
    setResultCostUnit(null)

    try {
      if (isVoiceAgent) {
        if (!audioBlob) {
          setError('Record a voice message first')
          return
        }
        if (audioSeconds > MAX_VOICE_SECONDS) {
          setError(`Voice message must be at most ${MAX_VOICE_SECONDS} seconds`)
          return
        }

        const presign = await v2UploadsPresign({
          tenantApiKey: effectiveTenantApiKey,
          contentType: audioBlob.type || 'audio/webm',
          filename: 'voice.webm',
        })

        const uploadResp = await fetch(presign.url, {
          method: 'PUT',
          headers: presign.requiredHeaders,
          body: audioBlob,
        })

        if (!uploadResp.ok) {
          throw new Error(`Audio upload failed (${uploadResp.status})`)
        }

        const resp = await v2ConsumerEnqueueRequest({
          tenantApiKey: effectiveTenantApiKey,
          consumerApiKey,
          agentId: selectedAgentId,
          prompt: effectivePrompt,
          dataType: 'AUDIO',
          audioS3Key: presign.key,
        })
        setRequestId(resp.requestId)
        setStatus(resp.status)
        setLastEnqueuedTenantApiKey(effectiveTenantApiKey)
        failureRecordedForRequestIdRef.current = null
        return
      }

      const resp = await v2ConsumerEnqueueRequest({
        tenantApiKey: effectiveTenantApiKey,
        consumerApiKey,
        agentId: selectedAgentId,
        prompt: effectivePrompt,
      })
      setRequestId(resp.requestId)
      setStatus(resp.status)
      setLastEnqueuedTenantApiKey(effectiveTenantApiKey)
      failureRecordedForRequestIdRef.current = null
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function loadUsage(params: { append: boolean; cursor?: string }) {
    if (!consumerApiKey) return
    setError(null)
    setUsageLoading(true)
    try {
      const resp = await v2ConsumerListUsageHistory({
        consumerApiKey,
        limit: 50,
        cursor: params.cursor,
        from: toIsoOrUndefined(usageFrom),
        to: toIsoOrUndefined(usageTo),
        agentIds: usageAgents.map((a) => a.id),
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

  const agentOptions = useMemo<SelectOption[]>(() => {
    return agents.map((a) => ({ id: a.id, label: `${a.name} (${a.agentType})` }))
  }, [agents])

  const usageColumns = useMemo<GridColDef<V2ConsumerUsageHistoryItem>[]>(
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
      { field: 'vendor', headerName: 'Vendor', width: 180, valueGetter: (_v, row) => row.vendor?.name ?? '' },
      { field: 'agent', headerName: 'Agent', width: 180, valueGetter: (_v, row) => row.agent?.name ?? '' },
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

  if (!loggedIn) {
    return (
      <div className={styles.page}>
        <AppBar position="static">
          <Toolbar>
            <Typography variant="h6">Consumer</Typography>
            <Box className={styles.grow} />
            <Button color="inherit" component={Link} to="/">
              Home
            </Button>
          </Toolbar>
        </AppBar>

        <div className={styles.content}>
          <Paper className={styles.card}>
            <div className={styles.paperInner}>
              <Typography variant="h5">Consumer Login</Typography>
              <Typography variant="body2" sx={{ opacity: 0.8, mt: 1 }}>
                Enter your tenant subscription API key and consumer API key.
              </Typography>

              <div className={styles.stack}>
                <TextField
                  label="Tenant subscription API key (x-tenant-api-key)"
                  value={tenantApiKey}
                  onChange={(e) => setTenantApiKey(e.target.value)}
                  placeholder="e.g. tenant_sub_key_tenant1_vendorA_123"
                />

                <TextField
                  label="Consumer API key (x-consumer-api-key)"
                  value={consumerApiKey}
                  onChange={(e) => setConsumerApiKey(e.target.value)}
                  placeholder="e.g. consumer_key_demo_123"
                />

                <div className={styles.row}>
                  <Button variant="contained" onClick={login} disabled={!tenantApiKey.trim() || !consumerApiKey.trim()}>
                    Login
                  </Button>
                  <Typography variant="body2" sx={{ opacity: 0.8 }}>
                    Seeded demo keys: tenant_sub_key_tenant1_vendorA_123 / consumer_key_demo_123
                  </Typography>
                </div>

                {error ? (
                  <Alert severity="error">{error}</Alert>
                ) : null}
              </div>
            </div>
          </Paper>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component={Link} to="/consumer" color="inherit" sx={{ textDecoration: 'none' }}>
            Consumer
          </Typography>
          <Box className={styles.grow} />
        </Toolbar>
      </AppBar>

      <div className={styles.content}>
        <Paper className={styles.card}>
          <div className={styles.paperInner}>
            <Box className={styles.tabHeader}>
              <Box>
                <Typography variant="h5">Consumer Panel</Typography>
                <Typography variant="body2" sx={{ opacity: 0.75, mt: 0.5 }}>
                  Use your tenant subscription key + consumer key to try agents and view your transaction history.
                </Typography>
              </Box>
              <Box className={styles.tabHeaderActions}>
                <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadAgents()} disabled={agentsLoading}>
                  Refresh agents
                </Button>
                <Button variant="outlined" startIcon={<EditIcon />} onClick={openEditKeys}>
                  Edit keys
                </Button>
              </Box>
            </Box>

            {error ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            ) : null}

            <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
              <Tab value="try" label="Try" />
              <Tab value="transactions" label="Transactions" />
            </Tabs>

            <Dialog open={editKeysOpen} onClose={() => setEditKeysOpen(false)} maxWidth="sm" fullWidth>
              <DialogTitle>Edit Keys</DialogTitle>
              <DialogContent sx={{ display: 'grid', gap: 2, pt: 2 }}>
                <TextField
                  label="Tenant subscription API key (x-tenant-api-key)"
                  value={editTenantApiKey}
                  onChange={(e) => setEditTenantApiKey(e.target.value)}
                />
                <TextField
                  label="Consumer API key (x-consumer-api-key)"
                  value={editConsumerApiKey}
                  onChange={(e) => setEditConsumerApiKey(e.target.value)}
                />
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setEditKeysOpen(false)}>Cancel</Button>
                <Button variant="contained" onClick={saveEditedKeys} disabled={!editTenantApiKey.trim() || !editConsumerApiKey.trim()}>
                  Save
                </Button>
              </DialogActions>
            </Dialog>

            <div className={styles.toolbarSpacer} />

            {tab === 'try' ? (
              <div className={styles.stack}>
                <TextField
                  select
                  label="Agent"
                  SelectProps={{ native: true }}
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                >
                  {agents.length === 0 ? <option value="">(no agents)</option> : null}
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.agentType})
                    </option>
                  ))}
                </TextField>

                <TextField
                  label="Prompt"
                  multiline
                  minRows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_CHARS))}
                  helperText={`${prompt.length}/${MAX_PROMPT_CHARS}`}
                />

                {(selectedAgent?.agentType === 'VOICEBOT' || selectedAgent?.agentType === 'CHAT_VOICE_BOT') ? (
                  <Paper variant="outlined" className={styles.paperInner}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      Voice message (max {MAX_VOICE_SECONDS}s)
                    </Typography>

                    <div className={styles.row}>
                      {!isRecording ? (
                        <Button variant="contained" onClick={() => void startRecording()} disabled={agentsLoading}>
                          Start recording
                        </Button>
                      ) : (
                        <Button variant="contained" color="warning" onClick={() => void stopRecording(false)}>
                          Stop recording
                        </Button>
                      )}
                      <Button variant="outlined" onClick={clearRecording} disabled={!audioBlob && !isRecording}>
                        Clear
                      </Button>
                      <Typography variant="body2" sx={{ opacity: 0.75 }}>
                        {isRecording ? 'Recording…' : audioBlob ? 'Recorded' : 'Not recorded'} — {Math.min(audioSeconds, MAX_VOICE_SECONDS)}s
                      </Typography>
                    </div>
                  </Paper>
                ) : null}

                <TextField
                  select
                  label="Vendor / subscription key"
                  SelectProps={{ native: true }}
                  value={selectedSubscriptionApiKey}
                  onChange={(e) => setSelectedSubscriptionApiKey(e.target.value)}
                  disabled={!selectedAgent}
                >
                  {subscriptionOptions.length === 0 ? <option value="">(uses the login subscription key)</option> : null}
                  {subscriptionOptions.map((o) => (
                    <option key={o.apiKey} value={o.apiKey} disabled={o.disabled}>
                      {o.label}
                    </option>
                  ))}
                </TextField>

                <div className={styles.row}>
                  <Button
                    variant="contained"
                    onClick={() => void enqueue()}
                    disabled={!selectedAgentId || !prompt.trim()}
                  >
                    Enqueue request
                  </Button>

                  <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={() => void loadAgents()} disabled={agentsLoading}>
                    Reload
                  </Button>
                </div>

                <Paper variant="outlined" className={styles.paperInner}>
                  <div className={styles.row}>
                    <Box>
                      <Typography variant="caption" sx={{ opacity: 0.75 }}>
                        Request ID
                      </Typography>
                      <Typography variant="body2">{requestId ?? '-'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" sx={{ opacity: 0.75 }}>
                        Status
                      </Typography>
                      <Typography variant="body2">{status ?? '-'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" sx={{ opacity: 0.75 }}>
                        Tokens
                      </Typography>
                      <Typography variant="body2">{resultTokens ?? '-'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" sx={{ opacity: 0.75 }}>
                        Cost
                      </Typography>
                      <Typography variant="body2">
                        {resultCost != null && resultCostUnit ? `${resultCost} ${resultCostUnit}` : '-'}
                      </Typography>
                    </Box>
                  </div>

                  <Typography variant="caption" sx={{ opacity: 0.75, display: 'block', mt: 2 }}>
                    Response
                  </Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                    {resultText ?? '-'}
                  </Typography>
                </Paper>
              </div>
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
                    options={agentOptions}
                    value={usageAgents}
                    onChange={(_e, v) => setUsageAgents(v)}
                    getOptionLabel={(o) => o.label}
                    renderInput={(params) => <TextField {...params} label="Agents" size="small" fullWidth />}
                  />
                </Box>

                <div className={styles.row}>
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
                </div>

                <div className={styles.tableWrap}>
                  <DataGrid rows={usageItems} columns={usageColumns} disableRowSelectionOnClick />
                </div>
              </>
            ) : null}
          </div>
        </Paper>
      </div>
    </div>
  )
}
