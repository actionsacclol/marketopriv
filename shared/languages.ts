// The app's languages (user, 2026-12-12: users asked for a language option). English is the source; the others are
// translations of the pages' text (src/i18n/locales). Kip answers in the chosen one too. What the AI reads (its rules,
// the tools' answers, a style's rules) stays in English, and posts follow each brand's own language.

export interface AppLanguage {
  code: string;
  /** In its own language, as the picker shows it. */
  native: string;
  /** In English, for Kip's instructions. */
  english: string;
}

export const LANGUAGES: AppLanguage[] = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'es', native: 'Español', english: 'Spanish' },
  { code: 'pt', native: 'Português (Brasil)', english: 'Brazilian Portuguese' },
  { code: 'fr', native: 'Français', english: 'French' },
  { code: 'de', native: 'Deutsch', english: 'German' },
  { code: 'ru', native: 'Русский', english: 'Russian' },
  { code: 'tr', native: 'Türkçe', english: 'Turkish' },
  { code: 'zh', native: '简体中文', english: 'Simplified Chinese' },
  { code: 'ja', native: '日本語', english: 'Japanese' },
];

export const languageOf = (code: string | undefined): AppLanguage => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
