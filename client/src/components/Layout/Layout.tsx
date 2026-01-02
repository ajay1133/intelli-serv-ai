import styles from './Layout.module.scss'

export type TabKey = 'agents' | 'try' | 'usage'

export function Layout(props: {
  apiKey: string
  onLogout: () => void
  tab: TabKey
  onTabChange: (tab: TabKey) => void
  children: React.ReactNode
}) {
  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div className={styles.brand}>VocalBridge Ops</div>
        <nav className={styles.nav}>
          <button
            className={props.tab === 'agents' ? styles.activeTab : styles.tab}
            onClick={() => props.onTabChange('agents')}
          >
            Agents
          </button>
          <button
            className={props.tab === 'try' ? styles.activeTab : styles.tab}
            onClick={() => props.onTabChange('try')}
          >
            Try It
          </button>
          <button
            className={props.tab === 'usage' ? styles.activeTab : styles.tab}
            onClick={() => props.onTabChange('usage')}
          >
            Usage
          </button>
        </nav>
        <div className={styles.right}>
          <span className={styles.apiKeyLabel}>API key set</span>
          <button className={styles.logout} onClick={props.onLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className={styles.main}>{props.children}</main>
    </div>
  )
}
