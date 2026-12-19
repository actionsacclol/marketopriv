import { useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import type { AutopilotEndpoint, AutopilotStatus } from '@shared/types';
import { PROVIDERS, providerById } from '@shared/providers';
import { GhostButton, PrimaryButton } from './ui';
import { useApp } from '../state/store';

// Autopilot > Which model, with OpenCode or Krypt Code picked: run on the app's own model, or on the user's own
// OpenAI-style endpoint (user, 2026-12-12: OpenRouter, FreeLLMAPI and the like, "thru opencode"). The hub writes it into
// the app's settings for the run folder (electron/apEndpoint.ts).

type Act = (f: () => Promise<{ ok: boolean; data?: AutopilotStatus; message?: string }>, done: string) => Promise<void>;

export function EndpointPicker({ st, disabled, act, app = 'OpenCode', own, children }: { st: AutopilotStatus; disabled: boolean; act: Act; /** The app the runs go through. */ app?: string; /** The first choice's label. */ own?: string; /** Shown under the first choice (Krypt Code: its model list). */ children?: ReactNode }) {
  const toast = useApp((s) => s.toast);
  const cur = st.endpoint;
  const [on, setOn] = useState(!!cur);
  const [provider, setProvider] = useState(cur?.provider ?? 'openrouter');
  const [baseUrl, setBaseUrl] = useState(cur?.baseUrl ?? providerById('openrouter').baseUrl);
  const [model, setModel] = useState(cur?.model ?? '');
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const p = providerById(provider);

  const pickProvider = (id: string): void => {
    setProvider(id);
    const np = providerById(id);
    if (np.baseUrl) setBaseUrl(np.baseUrl);
    setModels([]);
  };
  const load = async (): Promise<void> => {
    setLoading(true);
    const r = await window.marketo.autopilot.endpointModels({ baseUrl, key: key || undefined });
    setLoading(false);
    if (!r.ok || !r.data) return toast('error', r.message ?? 'Could not list the models.');
    setModels(r.data);
    toast('ok', `${r.data.length} models found.`);
  };
  const save = (): void => {
    const endpoint: AutopilotEndpoint = { provider, name: p.id === 'custom' ? 'Your endpoint' : p.name, baseUrl, model };
    void act(() => window.marketo.autopilot.setEndpoint({ endpoint, key }), `Autopilot runs through ${app} on ${model}.`).then(() => setKey(''));
  };
  const off = (): void => {
    setOn(false);
    if (cur) void act(() => window.marketo.autopilot.setEndpoint({ endpoint: null }), `Back on the model set in ${app} itself.`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} onClick={off} className={`rounded-lg border px-3 py-1.5 text-sm transition ${!on ? 'border-krypt-purple bg-krypt-purple/20 text-white' : 'border-white/10 text-white/70 hover:border-white/30'}`}>
          {own ?? `The model set in ${app}`}
        </button>
        <button type="button" disabled={disabled} onClick={() => setOn(true)} className={`rounded-lg border px-3 py-1.5 text-sm transition ${on ? 'border-krypt-purple bg-krypt-purple/20 text-white' : 'border-white/10 text-white/70 hover:border-white/30'}`}>
          My own endpoint (OpenRouter, FreeLLMAPI, …)
        </button>
      </div>
      {!on && children}
      {on && (
        <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-krypt-muted">
              Provider
              <select className="input w-full text-sm" value={provider} disabled={disabled} onChange={(e) => pickProvider(e.target.value)}>
                {PROVIDERS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-krypt-muted">
              Address (OpenAI-compatible, ends in /v1)
              <input className="input w-full text-sm" value={baseUrl} disabled={disabled} placeholder="https://…/v1" onChange={(e) => setBaseUrl(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-krypt-muted">
              API key {st.endpointKey && <span className="text-emerald-400">(saved: leave empty to keep it)</span>}
              <input className="input w-full text-sm" type="password" autoComplete="off" value={key} disabled={disabled} placeholder={p.local ? 'Not needed on this computer' : st.endpointKey ? '••••••••' : 'Paste the key'} onChange={(e) => setKey(e.target.value)} />
              {p.keyUrl && (
                <button type="button" className="text-krypt-purple hover:underline" onClick={() => void window.marketo.app.openExternal(p.keyUrl!)}>
                  Get a key
                </button>
              )}
            </label>
            <label className="space-y-1 text-xs text-krypt-muted">
              Model
              <span className="flex gap-2">
                <input className="input w-full text-sm" list="ap-endpoint-models" value={model} disabled={disabled} placeholder="e.g. anthropic/claude-sonnet-4.5" onChange={(e) => setModel(e.target.value)} />
                <GhostButton small disabled={disabled || loading} onClick={() => void load()}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> List
                </GhostButton>
              </span>
              <datalist id="ap-endpoint-models">
                {models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </label>
          </div>
          <p className="text-xs leading-relaxed text-krypt-muted">
            Pick a strong model that can use tools. A run takes many steps, so free or small models often stop halfway or hit their rate limit. While this is on, the key is
            also kept in the autopilot folder for {app} to read (it cannot read the hub&apos;s encrypted copy); switching back removes it.
          </p>
          <div className="flex items-center gap-2">
            <PrimaryButton disabled={disabled || !baseUrl || !model} onClick={save}>
              Use this endpoint
            </PrimaryButton>
            {cur && (
              <span className="text-xs text-krypt-muted">
                Now: {cur.model} at {cur.baseUrl}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
