import { useApp } from '../state/store';

// Which screen the setup wizard opens on. A button on Home's setup checklist asks for one ("Add the extension" opens
// the Accounts screen); the wizard reads it when it opens and clears it once it is on screen.

let next: string | null = null;

/** Open the setup wizard, on that screen when one is given (it falls back to the first screen it can show). */
export function openWizardAt(step?: string): void {
  next = step ?? null;
  useApp.getState().setWizard(true);
}

/** The screen asked for, if any (the wizard's first render reads it). */
export const wizardStartStep = (): string | null => next;

/** The wizard is on screen: the next open starts fresh. */
export function clearWizardStart(): void {
  next = null;
}
