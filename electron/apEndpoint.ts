// Autopilot on the user's own model endpoint, through OpenCode (user, 2026-12-12: "we can add thru opencode", for
// OpenRouter, FreeLLMAPI and the like). OpenCode reads opencode.json from the folder a run starts in: the hub adds a
// provider there that speaks the OpenAI-style API at the user's address, and makes it the run's model. The key is kept
// encrypted by the hub; OpenCode can only read a key from its settings, an environment value or a file, so while
// the endpoint is on, the run folder holds it in endpoint.key (removed when the endpoint is switched off).

import fs from 'node:fs';
import path from 'node:path';
import type { ActionResult, AutopilotEndpoint } from '../shared/types';
import * as instance from './instance';
import { SecretFile } from './secret';

export const PROVIDER_ID = 'marketo-endpoint';
const KEY_FILE = 'endpoint.key';

export const endpointKey = new SecretFile(() => path.join(instance.ROOT, 'autopilot-endpoint-key.bin'));

export const cleanBase = (u: string): string => String(u ?? '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');

/** A model name as endpoints write them: letters, digits and . _ - : / @ (OpenRouter's are "maker/model"). */
export const ENDPOINT_MODEL = /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,127}$/;

export function checkEndpoint(e: AutopilotEndpoint): string | null {
  if (!/^https?:\/\/[^\s]+$/i.test(e.baseUrl)) return 'The address must start with http:// or https://, e.g. https://openrouter.ai/api/v1.';
  if (!ENDPOINT_MODEL.test(e.model)) return 'Pick or type a model name (e.g. anthropic/claude-sonnet-4.5 on OpenRouter).';
  return null;
}

/** The provider block and model OpenCode needs, and the key file beside it (null when the endpoint is off). */
export function opencodeEndpoint(dir: string, e: AutopilotEndpoint | undefined): Record<string, unknown> {
  const keyPath = path.join(dir, KEY_FILE);
  const key = e ? endpointKey.get() : '';
  if (!e) {
    fs.rmSync(keyPath, { force: true });
    return {};
  }
  if (key) fs.writeFileSync(keyPath, key, { encoding: 'utf8', mode: 0o600 });
  else fs.rmSync(keyPath, { force: true });
  return {
    provider: {
      [PROVIDER_ID]: {
        npm: '@ai-sdk/openai-compatible',
        name: e.name || 'Your endpoint (Marketo)',
        // {file:...} is read by OpenCode relative to this settings file; a local server with no key gets a stand-in.
        options: { baseURL: e.baseUrl, apiKey: key ? `{file:./${KEY_FILE}}` : 'none' },
        models: { [e.model]: { name: e.model } },
      },
    },
    model: `${PROVIDER_ID}/${e.model}`,
  };
}

/** The endpoint's models (GET /models), to pick from on the Autopilot page. */
export async function endpointModels(baseUrl: string, key?: string): Promise<ActionResult<string[]>> {
  const base = cleanBase(baseUrl);
  if (!/^https?:\/\//i.test(base)) return { ok: false, message: 'The address must start with http:// or https://.' };
  const k = key?.trim() || endpointKey.get();
  try {
    const res = await fetch(`${base}/models`, { headers: k ? { Authorization: `Bearer ${k}` } : {}, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 300);
      return { ok: false, message: `The endpoint answered ${res.status}${body ? `: ${body}` : ''}` };
    }
    const j = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = (j.data ?? []).map((m) => String(m.id ?? '')).filter(Boolean).sort();
    return ids.length ? { ok: true, data: ids } : { ok: false, message: 'The endpoint listed no models. Type the model name by hand.' };
  } catch (e) {
    return { ok: false, message: `Could not reach ${base}: ${(e as Error).message}` };
  }
}
