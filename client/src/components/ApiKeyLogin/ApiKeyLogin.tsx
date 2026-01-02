import { useState } from 'react'
import styles from './ApiKeyLogin.module.scss'

export function ApiKeyLogin(props: { onLogin: (apiKey: string) => void }) {
  const [value, setValue] = useState('')

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>VocalBridge Ops</h1>
      <p className={styles.subtitle}>Enter your tenant API key to continue.</p>

      <div className={styles.form}>
        <label className={styles.label}>
          API Key
          <input
            className={styles.input}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. tenant_key_acme_123"
            autoFocus
          />
        </label>

        <button
          className={styles.button}
          onClick={() => props.onLogin(value.trim())}
          disabled={!value.trim()}
        >
          Login
        </button>
      </div>

      <div className={styles.hint}>
        <div>Seeded keys:</div>
        <div className={styles.keys}>tenant_key_acme_123</div>
        <div className={styles.keys}>tenant_key_umbrella_456</div>
      </div>
    </div>
  )
}
