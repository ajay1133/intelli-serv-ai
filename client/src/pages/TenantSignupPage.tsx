import { useState } from 'react'
import { Link, useHistory } from 'react-router-dom'
import { v2TenantRegister } from '../api/v2Auth'

export function TenantSignupPage() {
  const history = useHistory()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [accountType, setAccountType] = useState<'INDIVIDUAL' | 'ORGANIZATION'>('ORGANIZATION')
  const [organizationName, setOrganizationName] = useState('')
  const [organizationAddress, setOrganizationAddress] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function submit() {
    setError(null)
    setLoading(true)
    try {
      await v2TenantRegister({
        name: name.trim(),
        email: email.trim(),
        accountType,
        organizationName: accountType === 'ORGANIZATION' ? organizationName.trim() : undefined,
        organizationAddress: accountType === 'ORGANIZATION' ? organizationAddress.trim() : undefined,
      })
      setSuccess(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ width: 900, maxWidth: '92vw' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>Create Tenant Account</h1>
        <Link to="/" style={{ fontSize: 14, opacity: 0.85 }}>
          Home
        </Link>
        <Link to="/tenant" style={{ fontSize: 14, opacity: 0.85, marginLeft: 'auto' }}>
          Back to login
        </Link>
      </div>

      <p style={{ marginTop: 10, opacity: 0.85 }}>
        Enter the same details an admin would. You’ll receive a temporary password and a reset link via mock email.
      </p>

      <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }} />
        </label>

        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }} />
        </label>

        <label>
          Account type
          <select value={accountType} onChange={(e) => setAccountType(e.target.value as any)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }}>
            <option value="INDIVIDUAL">INDIVIDUAL</option>
            <option value="ORGANIZATION">ORGANIZATION</option>
          </select>
        </label>

        {accountType === 'ORGANIZATION' ? (
          <>
            <label>
              Organization name
              <input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }} />
            </label>
            <label>
              Organization address
              <input value={organizationAddress} onChange={(e) => setOrganizationAddress(e.target.value)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }} />
            </label>
          </>
        ) : null}

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => void submit()} disabled={loading || !name.trim() || !email.trim()}>
            {loading ? 'Creating…' : 'Create account'}
          </button>

          {success ? (
            <button
              onClick={() => {
                history.push('/tenant')
              }}
            >
              Go to tenant login
            </button>
          ) : null}
        </div>

        {success ? (
          <div style={{ border: '1px solid #444', borderRadius: 12, padding: 12, opacity: 0.9 }}>
            Account created. Check mock email for your temporary password and reset link.
            <div style={{ marginTop: 8, opacity: 0.8, fontSize: 13 }}>
              Tip: open Admin panel → “Mock emails (temporary passwords)”.
            </div>
          </div>
        ) : null}

        {error ? <div style={{ color: 'tomato' }}>{error}</div> : null}
      </div>
    </div>
  )
}
