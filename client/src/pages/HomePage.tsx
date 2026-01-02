import { useEffect, useMemo, useState } from 'react'
import { AdminPanelPage } from './AdminPanelPage'
import { ConsumerPanelPage } from './ConsumerPanelPage'
import { TenantPanelPage } from './TenantPanelPage'
import { VendorPanelPage } from './VendorPanelPage'
import { v2TenantRegister, v2UnifiedLogin, v2VendorRegister } from '../api/v2Auth'
import styles from './HomePage.module.scss'

type Slide = {
  key: string
  title: string
  caption: string
  render: () => React.ReactNode
}

function SvgFrame(props: { title: string; children: React.ReactNode }) {
  return (
    <svg className={styles.illustration} viewBox="0 0 1200 520" role="img" aria-label={props.title}>
      <defs>
        <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#1f2937" />
          <stop offset="100%" stopColor="#111827" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="1200" height="520" rx="18" fill="url(#bg)" />
      <rect x="28" y="28" width="1144" height="464" rx="14" fill="rgba(255,255,255,0.03)" stroke="#444" />
      {props.children}
    </svg>
  )
}

function Card(props: { x: number; y: number; w: number; h: number; title: string; lines: string[] }) {
  return (
    <g>
      <rect
        x={props.x}
        y={props.y}
        width={props.w}
        height={props.h}
        rx="14"
        fill="rgba(255,255,255,0.05)"
        stroke="#444"
      />
      <text x={props.x + 18} y={props.y + 34} fill="rgba(255,255,255,0.92)" fontSize="18" fontWeight="700">
        {props.title}
      </text>
      {props.lines.map((l, i) => (
        <text
          key={i}
          x={props.x + 18}
          y={props.y + 64 + i * 22}
          fill="rgba(255,255,255,0.82)"
          fontSize="15"
        >
          {l}
        </text>
      ))}
    </g>
  )
}

function Arrow(props: { x1: number; y1: number; x2: number; y2: number }) {
  return (
    <g>
      <line x1={props.x1} y1={props.y1} x2={props.x2} y2={props.y2} stroke="#646cff" strokeWidth="3" opacity="0.9" />
      <circle cx={props.x2} cy={props.y2} r="6" fill="#646cff" />
    </g>
  )
}

export function HomePage() {
  type Role = 'ADMIN' | 'VENDOR' | 'TENANT' | 'CONSUMER'
  type Page = 'HOME' | Role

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

  function safeRemoveItem(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }

  const [activePage, setActivePage] = useState<Page>('HOME')
  const [authOpen, setAuthOpen] = useState(false)
  const [signupOpen, setSignupOpen] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [consumerApiKey, setConsumerApiKey] = useState('')

  const [signupType, setSignupType] = useState<'VENDOR' | 'TENANT'>('VENDOR')
  const [signupName, setSignupName] = useState('')
  const [signupEmail, setSignupEmail] = useState('')
  const [signupTenantAccountType, setSignupTenantAccountType] = useState<'INDIVIDUAL' | 'ORGANIZATION'>('INDIVIDUAL')
  const [signupOrgName, setSignupOrgName] = useState('')
  const [signupOrgAddress, setSignupOrgAddress] = useState('')

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isLoggedIn = activePage !== 'HOME'
  const showSignup = signupOpen
  const showAuth = authOpen && !signupOpen
  const showGallery = activePage === 'HOME' && !showAuth && !showSignup

  useEffect(() => {
    setEmail(safeGetItem('v2_vendor_email') || safeGetItem('v2_tenant_email') || 'admin@example.com')
    setPassword(safeGetItem('v2_vendor_password') || safeGetItem('v2_tenant_password') || 'TempPassword123!')
    setConsumerApiKey(safeGetItem('v2_consumer_api_key') || '')
  }, [])

  function logoutAll() {
    safeRemoveItem('v2_admin_access_token')
    safeRemoveItem('v2_admin_refresh_token')
    safeRemoveItem('v2_vendor_access_token')
    safeRemoveItem('v2_vendor_refresh_token')
    safeRemoveItem('v2_tenant_access_token')
    safeRemoveItem('v2_tenant_refresh_token')
    safeRemoveItem('v2_consumer_api_key')

    setActivePage('HOME')
    setError(null)
    setMessage('Logged out')
    setAuthOpen(false)
    setSignupOpen(false)
  }

  async function loginWithApiKey() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const key = consumerApiKey.trim()
      if (!key) throw new Error('Enter a consumer API key')
      safeSetItem('v2_consumer_api_key', key)
      setConsumerApiKey(key)
      setActivePage('CONSUMER')
      setAuthOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function loginWithEmailPassword() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const e = email.trim()
      if (!e || !password) throw new Error('Enter email and password')

      const resp = await v2UnifiedLogin({ email: e, password })

      if (resp.role === 'ADMIN') {
        safeSetItem('v2_admin_access_token', resp.accessToken)
        safeSetItem('v2_admin_refresh_token', resp.refreshToken)
        setActivePage('ADMIN')
      } else if (resp.role === 'VENDOR') {
        safeSetItem('v2_vendor_access_token', resp.accessToken)
        safeSetItem('v2_vendor_refresh_token', resp.refreshToken)
        safeSetItem('v2_vendor_email', e)
        safeSetItem('v2_vendor_password', password)
        setActivePage('VENDOR')
      } else {
        safeSetItem('v2_tenant_access_token', resp.accessToken)
        safeSetItem('v2_tenant_refresh_token', resp.refreshToken)
        safeSetItem('v2_tenant_email', e)
        safeSetItem('v2_tenant_password', password)
        setActivePage('TENANT')
      }

      setAuthOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function signup() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const n = signupName.trim()
      const e = signupEmail.trim()
      if (!n || !e) throw new Error('Enter name and email')

      if (signupType === 'VENDOR') {
        await v2VendorRegister({ name: n, email: e, totalTokens: 0 })
        setMessage('Vendor registered. Check mock email (admin can also view /v2/admin/mock-emails).')
      } else {
        await v2TenantRegister({
          name: n,
          email: e,
          accountType: signupTenantAccountType,
          organizationName: signupTenantAccountType === 'ORGANIZATION' ? signupOrgName.trim() || undefined : undefined,
          organizationAddress: signupTenantAccountType === 'ORGANIZATION' ? signupOrgAddress.trim() || undefined : undefined,
        })
        setMessage('Tenant registered. Check mock email (admin can also view /v2/admin/mock-emails).')
      }

      setSignupOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const slides = useMemo<Slide[]>(
    () => [
      {
        key: 'vendor-plans-tenants',
        title: 'Vendors → Subscription Plans → Manage Tenants',
        caption: 'Vendors publish plans, onboard tenants, and manage billing, rate limits, and validity.',
        render: () => (
          <SvgFrame title="Vendors → Subscription Plans → Manage Tenants">
            <text x="60" y="88" fill="rgba(255,255,255,0.92)" fontSize="24" fontWeight="800">
              Vendor → Plans → Tenants
            </text>
            <Card x={70} y={120} w={320} h={220} title="Vendor" lines={['Login via JWT', 'Create subscription plans', 'Set tokens & pricing']} />
            <Card x={440} y={120} w={330} h={220} title="Subscription Plans" lines={['Validity window', 'Token bundles', 'Cost unit + rate']} />
            <Card x={820} y={120} w={310} h={220} title="Manage Tenants" lines={['Billing + token usage', 'Rate limits', 'Validity / status']} />
            <Arrow x1={390} y1={230} x2={440} y2={230} />
            <Arrow x1={770} y1={230} x2={820} y2={230} />
          </SvgFrame>
        ),
      },
      {
        key: 'tenant-agents-billing-consumers',
        title: 'Tenants → Create Agents, Billing, Consumers',
        caption: 'Tenants create chatbots/voicebots, manage billing, and add consumers for access and tracking.',
        render: () => (
          <SvgFrame title="Tenants → Create Agents, Billing, Consumers">
            <text x="60" y="88" fill="rgba(255,255,255,0.92)" fontSize="24" fontWeight="800">
              Tenant → Agents → Consumers
            </text>
            <Card x={70} y={120} w={320} h={240} title="Tenant" lines={['Login via JWT', 'Create agents', 'View billing & analytics']} />
            <Card x={440} y={120} w={330} h={240} title="Create Agents" lines={['Chatbots', 'Voicebots', 'Prompts + tools (MCP)']} />
            <Card x={820} y={120} w={310} h={240} title="Add Consumers" lines={['Create consumer accounts', 'Issue API keys', 'Track usage per consumer']} />
            <Arrow x1={390} y1={230} x2={440} y2={230} />
            <Arrow x1={770} y1={230} x2={820} y2={230} />
          </SvgFrame>
        ),
      },
      {
        key: 'consumer-usage-history',
        title: 'Consumers → Usage history',
        caption: 'Consumers can review their usage and history across chat/voice interactions.',
        render: () => (
          <SvgFrame title="Consumers → Usage history">
            <text x="60" y="88" fill="rgba(255,255,255,0.92)" fontSize="24" fontWeight="800">
              Consumer → Chatbot → Usage
            </text>
            <Card x={70} y={120} w={320} h={240} title="Consumer" lines={['API key access', 'Calls agents', 'Views usage history']} />
            <Card x={440} y={120} w={330} h={240} title="Chatbot" lines={['Chat / Voice session', 'Prompts + context', 'Gateway routes to vendors']} />
            <Card x={820} y={120} w={310} h={240} title="Usage history" lines={['Requests + timestamps', 'Tokens used & costs', 'By agent', 'Exports (CSV)']} />
            <Arrow x1={390} y1={250} x2={440} y2={250} />
            <Arrow x1={770} y1={250} x2={820} y2={250} />
          </SvgFrame>
        ),
      },
    ],
    [],
  )

  const [slideIndex, setSlideIndex] = useState(0)
  const slide = slides[Math.min(Math.max(slideIndex, 0), slides.length - 1)]

  useEffect(() => {
    const intervalMs = 5000
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length)
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [slides.length])

  function resetToHome() {
    setActivePage('HOME')
    setError(null)
    setMessage(null)
    setSignupOpen(false)
    setAuthOpen(false)
  }

  function goToDashboard() {
    // If the user is already logged in, treat the logo like a "go to dashboard" action.
    // Keep the current role page, but close any auth UI and clear transient messages.
    setError(null)
    setMessage(null)
    setSignupOpen(false)
    setAuthOpen(false)
  }

  function openLogin() {
    setError(null)
    setMessage(null)
    setSignupOpen(false)
    setAuthOpen(true)
  }

  function openSignup() {
    setError(null)
    setMessage(null)
    setAuthOpen(false)
    setSignupOpen(true)
  }

  const showAuthLike = showAuth || showSignup

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <button
          className={styles.logoButton}
          onClick={isLoggedIn ? goToDashboard : resetToHome}
          aria-label={isLoggedIn ? 'Dashboard' : 'Home'}
          title={isLoggedIn ? 'Dashboard' : 'Home'}
        >
          <span className={styles.logoWrap}>
            <img className={styles.logoImg} src="/logo.png" alt="logo" />
          </span>
        </button>

        <div className={styles.productName} aria-label="Product name">
          IntelliServAI
        </div>

        <div className={styles.headerActions}>
          {!isLoggedIn ? (
            <>
              <button className={styles.headerLink} onClick={openLogin}>
                Login
              </button>
              <span className={styles.headerDivider}>|</span>
              <button className={styles.headerLink} onClick={openSignup}>
                Sign Up
              </button>
            </>
          ) : (
            <button className={styles.headerButton} onClick={logoutAll}>
              Logout
            </button>
          )}
        </div>
      </header>

      <main className={styles.main}>
        {showAuth ? (
          <div className={styles.authGrid}>
            <section className={styles.authCard}>
              <h2 className={styles.cardTitle}>Sign In</h2>
              <p className={styles.cardSubtitle}>Access your IntelliServAI account.</p>

              <div className={styles.formGrid}>
                <label className={styles.label}>
                  Email address
                  <input className={styles.input} value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>

                <label className={styles.label}>
                  Password
                  <input
                    className={styles.input}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>

                <button className={styles.primaryButton} onClick={() => void loginWithEmailPassword()} disabled={busy}>
                  {busy ? 'Signing in…' : 'Next'}
                </button>
              </div>

              <div className={styles.divider}>
                <span className={styles.dividerLine} />
                <span className={styles.dividerText}>OR</span>
                <span className={styles.dividerLine} />
              </div>

              <div className={styles.formGrid}>
                <label className={styles.label}>
                  API Key
                  <input className={styles.input} value={consumerApiKey} onChange={(e) => setConsumerApiKey(e.target.value)} />
                </label>
                <button className={styles.primaryButton} onClick={() => void loginWithApiKey()} disabled={busy}>
                  {busy ? 'Saving…' : 'Use API Key'}
                </button>
                <div className={styles.hint}>Consumer access is API-key based.</div>
              </div>

              <div className={styles.secondaryBlock}>
                <div className={styles.secondaryPrompt}>New to IntelliServAI?</div>
                <button className={styles.secondaryButton} onClick={openSignup}>
                  Create Account
                </button>
              </div>
            </section>

            <aside className={styles.promoPane}>
              <div className={styles.promoTitle}>{slide.title}</div>
              <div className={styles.promoCaption}>{slide.caption}</div>
              <div className={styles.sliderRow}>
                <input
                  className={styles.slider}
                  type="range"
                  min={0}
                  max={slides.length - 1}
                  step={1}
                  value={slideIndex}
                  onChange={(e) => setSlideIndex(Number(e.target.value))}
                  aria-label="Slide"
                />
              </div>
              <div className={styles.promoArt}>{slide.render()}</div>
            </aside>
          </div>
        ) : null}

        {showSignup ? (
          <div className={styles.authGridReverse}>
            <aside className={styles.promoPane}>
              <div className={styles.promoTitle}>Try IntelliServAI at no cost</div>
              <div className={styles.promoCaption}>
                Start with usage visibility, billing analytics, and agent routing across vendors.
              </div>
              <div className={styles.sliderRow}>
                <input
                  className={styles.slider}
                  type="range"
                  min={0}
                  max={slides.length - 1}
                  step={1}
                  value={slideIndex}
                  onChange={(e) => setSlideIndex(Number(e.target.value))}
                  aria-label="Slide"
                />
              </div>
              <div className={styles.promoArt}>{slide.render()}</div>
            </aside>

            <section className={styles.authCard}>
              <h2 className={styles.cardTitle}>Create account</h2>
              <p className={styles.cardSubtitle}>Register for access.</p>

              <div className={styles.formGrid}>
                <label className={styles.label}>
                  Account type
                  <select className={styles.select} value={signupType} onChange={(e) => setSignupType(e.target.value as any)}>
                    <option value="VENDOR">Vendor</option>
                    <option value="TENANT">Tenant</option>
                  </select>
                </label>

                <label className={styles.label}>
                  Name
                  <input className={styles.input} value={signupName} onChange={(e) => setSignupName(e.target.value)} />
                </label>
                <label className={styles.label}>
                  Email address
                  <input className={styles.input} value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} />
                </label>

                {signupType === 'TENANT' ? (
                  <>
                    <label className={styles.label}>
                      Account Type
                      <select
                        className={styles.select}
                        value={signupTenantAccountType}
                        onChange={(e) => setSignupTenantAccountType(e.target.value as any)}
                      >
                        <option value="INDIVIDUAL">INDIVIDUAL</option>
                        <option value="ORGANIZATION">ORGANIZATION</option>
                      </select>
                    </label>
                    {signupTenantAccountType === 'ORGANIZATION' ? (
                      <>
                        <label className={styles.label}>
                          Organization Name
                          <input className={styles.input} value={signupOrgName} onChange={(e) => setSignupOrgName(e.target.value)} />
                        </label>
                        <label className={styles.label}>
                          Organization Address
                          <input className={styles.input} value={signupOrgAddress} onChange={(e) => setSignupOrgAddress(e.target.value)} />
                        </label>
                      </>
                    ) : null}
                  </>
                ) : null}

                <button className={styles.primaryButton} onClick={() => void signup()} disabled={busy}>
                  {busy ? 'Submitting…' : 'Create Account'}
                </button>
                <div className={styles.hint}>Password is sent via mock email.</div>

                <button className={styles.secondaryButton} onClick={openLogin}>
                  Sign in to an existing account
                </button>
              </div>
            </section>
          </div>
        ) : null}

        {!showAuthLike && !isLoggedIn ? (
          <div className={styles.homeWrap}>
            <div className={styles.hero}>
              <h1 className={styles.title}>IntelliServAI</h1>
              <p className={styles.subtitle}>Integrate with us and manage AI Agents, MCP Servers, Billing, Analytics & more.</p>
            </div>

            {showGallery ? (
              <section className={styles.gallery}>
                <div className={styles.galleryHeader}>
                  <h2 className={styles.galleryTitle}>{slide.title}</h2>
                  <div className={styles.badge}>
                    {slideIndex + 1}/{slides.length}
                  </div>
                </div>
                <p className={styles.galleryCaption}>{slide.caption}</p>

                <div className={styles.sliderRow}>
                  <input
                    className={styles.slider}
                    type="range"
                    min={0}
                    max={slides.length - 1}
                    step={1}
                    value={slideIndex}
                    onChange={(e) => setSlideIndex(Number(e.target.value))}
                    aria-label="Slide"
                  />
                </div>

                <div className={styles.illustrationWrap}>{slide.render()}</div>
              </section>
            ) : null}
          </div>
        ) : null}

        {activePage === 'ADMIN' ? (
          <div className={styles.panelWrap}>
            <AdminPanelPage />
          </div>
        ) : null}
        {activePage === 'VENDOR' ? (
          <div className={styles.panelWrap}>
            <VendorPanelPage />
          </div>
        ) : null}
        {activePage === 'TENANT' ? (
          <div className={styles.panelWrap}>
            <TenantPanelPage />
          </div>
        ) : null}
        {activePage === 'CONSUMER' ? (
          <div className={styles.panelWrap}>
            <ConsumerPanelPage />
          </div>
        ) : null}

        {error ? <div className={styles.error}>{error}</div> : null}
        {message ? <div className={styles.message}>{message}</div> : null}
      </main>

      <footer className={styles.footer}>
        MIT License | Copyright © {new Date().getFullYear()}
      </footer>
    </div>
  )
}
