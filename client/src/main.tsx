import React from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import './index.css'
import { AppRouter } from './routes/AppRouter'
import { appTheme } from './theme'

function ensureRootHostExists(): HTMLElement {
  const existing = document.getElementById('root')
  if (existing) return existing

  const host = document.createElement('div')
  host.id = 'root'

  const script = document.querySelector('script[type="module"]')
  if (script?.parentNode) {
    script.parentNode.insertBefore(host, script)
  } else {
    document.body.appendChild(host)
  }

  return host
}

function ensureVisible(el: HTMLElement) {
  el.style.setProperty('display', 'block', 'important')
  el.style.setProperty('visibility', 'visible', 'important')
  el.style.setProperty('opacity', '1', 'important')
  el.style.setProperty('width', '100%', 'important')
  el.style.setProperty('min-height', '100vh', 'important')
}

function isPlainModeEnabled(): boolean {
  try {
    const qs = new URLSearchParams(window.location.search)
    return qs.get('plain') === '1' || qs.get('plan') === '1'
  } catch {
    return false
  }
}

function runPlainDomTest(root: HTMLElement) {
  ensureVisible(root)
  root.innerHTML = ''

  const box = document.createElement('div')
  box.id = 'plain-test'
  box.style.cssText = 'padding:18px;max-width:980px'

  const pre = document.createElement('pre')
  pre.id = 'plain-text'
  pre.style.cssText =
    'white-space:pre-wrap;word-break:break-word;border:1px solid #444;border-radius:12px;padding:12px'

  box.appendChild(pre)
  root.appendChild(box)

  let counter = 0
  const tick = () => {
    counter += 1
    ;(window as any).__plainCounter = counter
    ;(window as any)._plainCounter = counter
    pre.textContent =
      `[${new Date().toISOString()}] Plain DOM test running\n` +
      `counter: ${counter}\n` +
      `url: ${location.href}\n` +
      `userAgent: ${navigator.userAgent}`
  }

  tick()
  window.setInterval(tick, 250)
}

function renderFatal(root: HTMLElement, title: string, message: string, extra?: string) {
  ensureVisible(root)

  root.innerHTML = `
    <div style="width: 980px; max-width: 92vw; padding: 18px;">
      <h1 style="margin: 0; font-size: 26px; color: tomato;">Client crashed</h1>
      <p style="margin: 10px 0 0; opacity: 0.85;">A runtime error prevented this page from rendering.</p>
      <pre style="margin-top: 12px; white-space: pre-wrap; word-break: break-word; border: 1px solid #444; border-radius: 12px; padding: 12px;"></pre>
    </div>
  `

  const pre = root.querySelector('pre')
  if (!pre) return
  const lines = [
    `[${new Date().toISOString()}] ${title}`,
    message,
    extra ? `\n${extra}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  pre.textContent = lines
}

const root = ensureRootHostExists()
ensureVisible(root)

window.addEventListener('error', (event) => {
  const msg = event.error instanceof Error ? event.error.message : String(event.message)
  const extra = event.filename ? `Source: ${event.filename}:${event.lineno}:${event.colno}` : undefined
  renderFatal(root, 'window.error', msg, extra)
})

window.addEventListener('unhandledrejection', (event) => {
  const msg = event.reason instanceof Error ? event.reason.message : String(event.reason)
  renderFatal(root, 'unhandledrejection', msg)
})

if (isPlainModeEnabled() || (window as any).__SKIP_REACT__ === true) {
  runPlainDomTest(root)
} else {
  // Always render a visible placeholder first.
  if (!root.innerHTML.trim()) {
    root.textContent = 'Loading…'
  }

  createRoot(root).render(
    <React.StrictMode>
      <ThemeProvider theme={appTheme}>
        <CssBaseline />
        <AppRouter />
      </ThemeProvider>
    </React.StrictMode>,
  )
}
