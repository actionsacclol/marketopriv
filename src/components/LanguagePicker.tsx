import { useState } from 'react';
import { Languages } from 'lucide-react';
import { LANGUAGES } from '@shared/languages';
import { language, useLanguage } from '../i18n';

/** Setup > Language: the app's pages and Kip in another language. The same in every profile and window. */
export function LanguagePicker(): JSX.Element {
  const [code, setCode] = useState(language());
  const [busy, setBusy] = useState(false);
  const pick = async (next: string): Promise<void> => {
    if (next === code) return;
    setBusy(true);
    setCode(next);
    await window.marketo.app.setLanguage(next);
    await useLanguage(next);
    // Every page draws again in the new language.
    location.reload();
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Languages className="h-4 w-4 text-white/60" />
      <select aria-label="Language" data-notranslate="" className="input w-auto py-1.5 text-sm" value={code} disabled={busy} onChange={(e) => void pick(e.target.value)}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.native}
          </option>
        ))}
      </select>
      <span className="text-xs text-krypt-muted">The pages and Kip use this language. Posts keep your brand's own language.</span>
    </div>
  );
}
