import { Link } from 'react-router-dom'

export function PanelPage(props: { title: string; description: string }) {
  return (
    <div style={{ width: 900, maxWidth: '92vw' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>{props.title}</h1>
        <Link to="/" style={{ fontSize: 14, opacity: 0.85 }}>
          Home
        </Link>
      </div>

      <p style={{ marginTop: 10, opacity: 0.85 }}>{props.description}</p>

      <div style={{ marginTop: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Link to="/admin">Admin</Link>
        <Link to="/vendor">Vendor</Link>
        <Link to="/tenant">Tenant</Link>
        <Link to="/consumer">Consumer</Link>
      </div>
    </div>
  )
}
