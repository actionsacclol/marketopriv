import React, { Component, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { loadLanguage } from './i18n';

// An error outside a page (the sidebar, the backdrop, the wizard) used to take the whole screen down and leave an empty
// window that answers no tool. It is written to the hub's log, and the window loads again by itself: once, and not
// again within two minutes, so an error that comes back on every load shows a message instead of a loop.
const RELOADED = 'marketo.reloadedAt';
class RootBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: Error): { error: string } {
    return { error: e?.message || String(e) };
  }
  componentDidCatch(e: Error, info: { componentStack?: string | null }): void {
    console.error(`[page error] the whole window: ${e?.message || String(e)} ${(info?.componentStack ?? '').split('\n').slice(0, 6).join(' ').replace(/\s+/g, ' ')}`);
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(RELOADED)) || 0;
    } catch {
      /* storage is off: no automatic reload, the message below stays */
      return;
    }
    if (Date.now() - last < 120_000) return;
    try {
      sessionStorage.setItem(RELOADED, String(Date.now()));
    } catch {
      return;
    }
    setTimeout(() => location.reload(), 600);
  }
  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: 32, color: '#fecdd3', fontFamily: 'system-ui, sans-serif', fontSize: 14 }}>
        <div style={{ fontWeight: 600 }}>Krypt Marketo hit an error.</div>
        <div style={{ marginTop: 6, fontFamily: 'monospace', fontSize: 12, opacity: 0.8, wordBreak: 'break-word' }}>{this.state.error}</div>
        <button onClick={() => location.reload()} style={{ marginTop: 12, padding: '6px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
          Load it again
        </button>
      </div>
    );
  }
}

// The saved language's dictionary is loaded before the first page draws (Setup > Language).
void loadLanguage()
  .catch((e) => console.error(`[language] ${e instanceof Error ? e.message : String(e)}`))
  .finally(() =>
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <RootBoundary>
          <App />
        </RootBoundary>
      </React.StrictMode>,
    ),
  );
