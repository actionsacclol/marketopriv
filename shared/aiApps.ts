// What each AI app does with Marketo, in words a user can act on. Three things an AI can be used for:
//   chat     you talk to it yourself, in its own window, and it drives Marketo (every app here)
//   kip      Kip, the manager on the Kip page, thinks with it (a command-line program Marketo can start: electron/kipEngines.ts)
//   autopilot  the scheduled runs use it (every app Kip thinks with: shared/types AutopilotAi)
// Keep in step with kipEngines.ts and autopilot.ts (AIS) when either changes.

export interface AppCan {
  kip: boolean;
  autopilot: boolean;
  /** One line for what it cannot do and what to use instead. */
  note?: string;
}

/** By the MCP client id (electron/mcp/clients.ts). */
export const APP_CAN: Record<string, AppCan> = {
  'claude-code': { kip: true, autopilot: true },
  codex: { kip: true, autopilot: true },
  opencode: { kip: true, autopilot: true },
  'krypt-code': { kip: true, autopilot: true, note: 'Runs on the models of your Krypt plan: sign in once in Krypt Code (/connect, then Krypt).' },
  'krypt-desktop': { kip: true, autopilot: true, note: 'Kip and autopilot use the krypt-cli program the app comes with: nothing else to install. Sign in once in the app.' },
  'gemini-cli': { kip: true, autopilot: true },
  cursor: { kip: true, autopilot: true, note: "Kip and autopilot need Cursor's command-line agent (cursor-agent) installed and signed in." },
  vscode: { kip: true, autopilot: true, note: "Kip and autopilot need GitHub Copilot's command-line program (copilot) installed and signed in." },
  'claude-desktop': { kip: false, autopilot: false, note: 'Only a window, so Kip and autopilot cannot use it. Claude Code works with the same Claude account and does both.' },
  chatgpt: { kip: false, autopilot: false, note: 'Only a window, so Kip and autopilot cannot use it. Codex works with the same ChatGPT account and does both.' },
  antigravity: { kip: false, autopilot: false, note: 'Chat only for now: its command-line agent (agy) can hang when another program starts it (an open bug), so Kip and autopilot cannot use it yet. Claude Code, Codex, Gemini CLI or OpenCode do both.' },
  windsurf: { kip: false, autopilot: false, note: 'Only a window, so Kip and autopilot cannot use it. Claude Code, Codex, Gemini CLI or OpenCode do both.' },
};

/** The built-in chat with an API key (AI > Chat): chat and Kip, no autopilot. */
export const KEY_CAN: AppCan = { kip: true, autopilot: false, note: 'Billed by the provider per message. Autopilot runs need an AI app (Claude Code, Codex, Gemini CLI…).' };

export const canOf = (clientId: string): AppCan | undefined => APP_CAN[clientId];
