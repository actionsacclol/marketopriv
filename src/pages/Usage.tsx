import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BASELINE_RUN, CLAUDE_MODELS, HELPER_SHARE, THINK_SHARE, costAt, saverLevel, tierOf, typicalRun, withSaver } from '@shared/aiUsage';
import { EstimateCard, HistoryCard, ModelPicker, SaverSetting, UsageTierCard } from '../components/AiUsage';
import { Card, GhostButton, Page, Section } from '../components/ui';
import { KryptAgentCard } from '../components/KryptAgentCard';
import { refreshAutopilot, useApp } from '../state/store';

// AI > Usage: which model the scheduled runs use, what a day of them is likely
// to use, and what past runs did use. The same model setting as on the
// Autopilot page; it is here too because this is where its cost shows.

export default function Usage() {
  const st = useApp((s) => s.autopilot);
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const [busy, setBusy] = useState(false);
  useEffect(() => void refreshAutopilot(), []);

  if (!st) return <Page title="Usage">Loading…</Page>;
  const ai = st.ais.find((x) => x.id === st.ai);
  const picks = !!ai?.picksModel;
  const claude = st.ai === 'claude';
  const measured = !!ai?.measured;
  const saver = ai?.saves ? saverLevel(st.saver) : 'off';
  // What a smaller model saves on this computer's own typical run.
  const typical = typicalRun(st.usage ?? []) ?? BASELINE_RUN;
  const priceFor = (id: string): number => costAt(typical, CLAUDE_MODELS.find((m) => m.id === id)!.price!);
  const sonnetLess = Math.round((1 - priceFor('sonnet') / priceFor('fable')) * 100);
  const fable = CLAUDE_MODELS.find((m) => m.id === 'fable')!.price!;
  // Estimates against a run on High throughout (what the measured runs were): less hidden thinking is what saves.
  const lessOn = (lvl: 'lean' | 'strong'): number => Math.round((1 - costAt(withSaver(typical, lvl, 'high'), fable) / costAt(typical, fable)) * 100);
  const runsPerDay = st.times.length * Math.max(1, st.profiles?.length ?? 1);
  const tier = tierOf(st.tier);
  const setModel = async (m: string): Promise<void> => {
    setBusy(true);
    const r = await window.marketo.autopilot.setModel(m);
    setBusy(false);
    if (r.ok && r.data) {
      useApp.setState({ autopilot: r.data });
      toast('ok', m ? `Scheduled runs now use ${m}.` : 'Scheduled runs now use the model the AI app is set to.');
    } else toast('error', r.message ?? 'Could not save the model.');
  };

  return (
    <Page
      title="Usage"
      subtitle="How much AI your scheduled runs use: pick the model, see what a day is likely to take, and what past runs took."
      actions={
        <GhostButton small onClick={() => void refreshAutopilot()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </GhostButton>
      }
    >
      <Section title="Usage tier" description="How much of your AI plan the scheduled runs take. Pick the one for your plan: Low is made so a $20 plan lasts the whole month.">
        <UsageTierCard />
        <KryptAgentCard className="mt-3" />
      </Section>
      <div className="grid gap-6 xl:grid-cols-2">
        <div>
          <Section title="Model for scheduled runs" description="A bigger model reasons better and uses more of your plan or your API budget. When you talk to your AI yourself, it uses whatever model that app is on.">
            <Card className="space-y-2">
              {picks ? <ModelPicker key={st.ai} app={claude ? undefined : ai?.name} value={st.model} disabled={busy || st.running} onPick={(m) => void setModel(m)} /> : <p className="text-sm text-krypt-muted">{ai?.name ?? 'This AI app'} picks its own model: set it in the app itself.</p>}
              {st.running && <p className="text-xs text-krypt-muted">A run is going now; the model can be changed when it ends.</p>}
              <div className="flex items-center gap-2 border-t border-white/5 pt-2 text-xs text-krypt-muted">
                <span className="min-w-0 flex-1">
                  {st.on ? `Autopilot is on with ${ai?.name ?? 'your AI'}: ${st.times.length} run${st.times.length === 1 ? '' : 's'} a day.` : 'Autopilot is off, so nothing runs by itself yet. The estimate uses the run times set on the Autopilot page.'}
                </span>
                <GhostButton small onClick={() => go('autopilot')}>
                  Autopilot
                </GhostButton>
              </div>
            </Card>
          </Section>
          <Section title="Estimate" description="What a day of runs is likely to use.">
            <EstimateCard rows={st.usage ?? []} model={claude ? st.model : undefined} runsPerDay={runsPerDay} measurable={measured} saver={saver} tier={tier} />
          </Section>
        </div>
        <div>
          <Section title="Used so far" description="What runs and the built-in chat have used, day by day.">
            <HistoryCard rows={st.usage ?? []} measurable={measured} />
          </Section>
          <Section title="Use less" description="The usage tier above sets all of these at once. Each one by itself, biggest first:">
            <Card className="space-y-3 text-xs leading-relaxed text-white/75">
              <div>
                <div className="text-sm font-medium text-white">1 · A smaller model</div>
                <p className="mt-0.5">
                  The biggest saving by far: on a typical run Sonnet comes to about {sonnetLess}% less than Fable at API prices. Whether a smaller model does a full run as well has not been tried: watch the first reports after switching.
                </p>
              </div>
              <div className="border-t border-white/5 pt-3">
                <div className="mb-1.5 text-sm font-medium text-white">2 · Token saver</div>
                <SaverSetting full />
                {ai?.saves && (
                  <p className="mt-2">
                    What saves is less thinking. Measured on Krypt's runs (December 2026): about {Math.round(THINK_SHARE * 100)}% of what a run writes is hidden thinking, and the helpers are about {Math.round(HELPER_SHARE * 100)}% of a run. Summing the conversation up earlier, what the token saver used to do, saves
                    about nothing since helpers came in: a run rarely gets long enough, and each summary costs about what it saves. So it is only a safety net now. Estimates, not measured yet: helpers on Medium come to about {lessOn('lean')}% off a run at API prices against helpers on High, and Strong to about {lessOn('strong')}% plus what its fewer platforms and accounts save. Helpers are on Medium by default now (Autopilot page), so Lean only matters if you raised them. Your own numbers replace these once runs on a level are measured.
                  </p>
                )}
              </div>
              <div className="border-t border-white/5 pt-3">
                <div className="text-sm font-medium text-white">3 · Fewer platforms</div>
                <p className="mt-0.5">Every platform adds its own browsing to every run. Switching one off on the Accounts page takes its share of the steps away.</p>
              </div>
            </Card>
          </Section>
        </div>
      </div>
    </Page>
  );
}
