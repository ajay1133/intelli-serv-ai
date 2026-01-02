import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div style={{ width: 900, maxWidth: '92vw' }}>
      <h1 style={{ margin: 0, fontSize: 28 }}>Not Found</h1>
      <p style={{ marginTop: 10, opacity: 0.85 }}>That route does not exist.</p>
      <Link to="/">Go home</Link>
    </div>
  )
}
