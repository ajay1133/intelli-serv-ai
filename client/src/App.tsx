import { useEffect, useState } from 'react'
import { ApiKeyLogin } from './components/ApiKeyLogin/ApiKeyLogin'
import { Layout, type TabKey } from './components/Layout/Layout'
import { AgentsView } from './components/AgentsView/AgentsView'
import { TryChatView } from './components/TryChatView/TryChatView'
import { UsageView } from './components/UsageView/UsageView'
import styles from './App.module.scss'

const STORAGE_KEY = 'vbops_api_key'

function App() {
  const [apiKey, setApiKey] = useState<string>('')
  const [tab, setTab] = useState<TabKey>('agents')
  const [tryAgentId, setTryAgentId] = useState<string | undefined>(undefined)

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) setApiKey(saved)
  }, [])

  function login(key: string) {
    localStorage.setItem(STORAGE_KEY, key)
    setApiKey(key)
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY)
    setApiKey('')
    setTab('agents')
    setTryAgentId(undefined)
  }

  if (!apiKey) {
    return (
      <div className={styles.app}>
        <ApiKeyLogin onLogin={login} />
      </div>
    )
  }

  return (
    <div className={styles.app}>
      <Layout apiKey={apiKey} onLogout={logout} tab={tab} onTabChange={setTab}>
        {tab === 'agents' ? (
          <AgentsView
            apiKey={apiKey}
            onSelectAgent={(agentId) => {
              setTryAgentId(agentId)
              setTab('try')
            }}
          />
        ) : null}

        {tab === 'try' ? <TryChatView apiKey={apiKey} preselectedAgentId={tryAgentId} /> : null}
        {tab === 'usage' ? <UsageView apiKey={apiKey} /> : null}
      </Layout>
    </div>
  )
}

export default App
