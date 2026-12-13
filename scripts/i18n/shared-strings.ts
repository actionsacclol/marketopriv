// Text the hub's pages show that lives in shared/ (style cards and pages, presets, formats, warm-up, resources).
// Bundled and run by scripts/i18n/extract.mjs. Only what a page shows: the AI's own instructions are never translated
// (it gets them in English whatever the app language).

import { STYLES } from '../../shared/styles';
import { STYLE_PAGES } from '../../shared/stylePages';
import { PRESETS } from '../../shared/presets';
import { FORMATS } from '../../shared/formats';
import { PHASES, TT_PHASES, FB_PHASES, TH_PHASES, PIN_PHASES, DC_PHASES, X_PHASES } from '../../shared/warmup';
import { RESOURCES } from '../../shared/resources';

export function sharedStrings(): string[] {
  const out: string[] = [];
  const add = (...xs: Array<string | undefined>): void => {
    for (const x of xs) if (typeof x === 'string' && x) out.push(x);
  };
  // A style's rules are the AI's instructions: they stay in English.
  for (const s of STYLES) add(s.name, s.about, s.bestOn);
  for (const p of Object.values(STYLE_PAGES)) add(p.length, ...p.benefits, ...p.structure);
  for (const p of PRESETS) {
    add(p.name, p.tagline);
    for (const f of p.fields) add(f.label, f.help);
  }
  for (const f of FORMATS) add(f.name, f.pitch, ...f.structure);
  for (const ph of [...PHASES, ...TT_PHASES, ...FB_PHASES, ...TH_PHASES, ...PIN_PHASES, ...DC_PHASES, ...X_PHASES]) add(ph.name, ...ph.tasks);
  for (const sec of RESOURCES) {
    add(sec.title, sec.about);
    for (const i of sec.items) add(i.title, i.about, i.button, i.warning, i.extra?.label);
  }
  return out;
}
