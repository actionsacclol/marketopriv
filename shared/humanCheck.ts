import type { IgAccount, Site } from './types';
import { restDays, restUntil } from './rest';

// After a platform asks an account to prove it is human (Threads' "Confirm you're human", Instagram's challenge,
// Facebook's checkpoint, X's locked-account page, TikTok's puzzle), that platform stays read-only for the account for a
// while: scrolling and reading, nothing liked, followed, replied, reposted or posted. Asked for by the user on 2026-11-22
// after Threads checkpointed @yuhgodev.

export const HUMAN_CHECK_HOURS = 48;

/** When the read-only time after the last human check on this platform ends (null = none going). */
export function humanCheckUntil(a: Pick<IgAccount, 'humanCheck' | 'rest'>, site: Site, now = Date.now()): number | null {
  // A rest (shared/rest.ts) holds the platform the same way, for longer.
  const rest = restUntil(a, site, now);
  const at = Date.parse(a.humanCheck?.[site] ?? '');
  const check = Number.isFinite(at) && at + HUMAN_CHECK_HOURS * 3_600_000 > now ? at + HUMAN_CHECK_HOURS * 3_600_000 : null;
  return rest && check ? Math.max(rest, check) : (rest ?? check);
}

/** Why the platform is held now, in plain words (for the refusals and get_today). */
export function holdReason(a: Pick<IgAccount, 'humanCheck' | 'rest'>, site: Site, label: string, now = Date.now()): string {
  const r = restUntil(a, site, now) ? a.rest?.[site] : undefined;
  return r ? `${label} is resting this account (${r.reason}; rest ${r.strikes > 1 ? `number ${r.strikes}, ` : ''}${restDays(r)} days)` : `${label} asked this account to prove it is human`;
}
