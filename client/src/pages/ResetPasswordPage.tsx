import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { v2ConfirmPasswordReset, v2RequestPasswordReset } from '../api/v2Auth'

function useQuery() {
  const { search } = useLocation()
  return useMemo(() => new URLSearchParams(search), [search])
}

export function ResetPasswordPage() {
  const q = useQuery()
  const token = q.get('token') || ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [email, setEmail] = useState('')
  const [userType, setUserType] = useState<'VENDOR' | 'TENANT'>('TENANT')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [requested, setRequested] = useState(false)

  async function submitNewPassword() {
    if (!token) return
    setError(null)
    setLoading(true)
    try {
      await v2ConfirmPasswordReset({ token, newPassword, confirmPassword })
      setSuccess(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function requestLink() {
    setError(null)
    setLoading(true)
    try {
      await v2RequestPasswordReset({ userType, email: email.trim() })
      setRequested(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ width: 900, maxWidth: '92vw' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>Reset Password</h1>
        <Link to="/" style={{ fontSize: 14, opacity: 0.85 }}>
          Home
        </Link>
      </div>

      {token ? (
        <>
          <p style={{ marginTop: 10, opacity: 0.85 }}>Set a new password using the token from your email.</p>

          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            <label>
              New password
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }}
              />
            </label>

            <label>
              Confirm password
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }}
              />
            </label>

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => void submitNewPassword()} disabled={loading || !newPassword || !confirmPassword}>
                {loading ? 'Saving…' : 'Set new password'}
              </button>
              <Link to="/tenant">Tenant login</Link>
              <Link to="/vendor">Vendor login</Link>
            </div>

            {success ? (
              <div style={{ border: '1px solid #444', borderRadius: 12, padding: 12, opacity: 0.9 }}>
                Password updated. You can now log in.
              </div>
            ) : null}

            {error ? <div style={{ color: 'tomato' }}>{error}</div> : null}
          </div>
        </>
      ) : (
        <>
          <p style={{ marginTop: 10, opacity: 0.85 }}>
            Missing token. Request a new reset link and check mock email.
          </p>

          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            <label>
              Account type
              <select value={userType} onChange={(e) => setUserType(e.target.value as any)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }}>
                <option value="TENANT">TENANT</option>
                <option value="VENDOR">VENDOR</option>
              </select>
            </label>

            <label>
              Email
              <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #444' }} />
            </label>

            <button onClick={() => void requestLink()} disabled={loading || !email.trim()}>
              {loading ? 'Sending…' : 'Send reset link'}
            </button>

            {requested ? (
              <div style={{ border: '1px solid #444', borderRadius: 12, padding: 12, opacity: 0.9 }}>
                If that email exists, a reset link has been sent. Check Admin panel → Mock emails.
              </div>
            ) : null}

            {error ? <div style={{ color: 'tomato' }}>{error}</div> : null}
          </div>
        </>
      )}
    </div>
  )
}
