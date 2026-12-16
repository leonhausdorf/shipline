// The language of everything a person reads. A new language is a file in locales/ and an entry in LANGUAGES.

import { de } from './locales/de'
import { en } from './locales/en'
import type { Messages } from './locales/en'

const LANGUAGES = { en, de }
export type Language = keyof typeof LANGUAGES

let current: Messages = en

/** Texts in the chosen language. Call it while drawing, never at module load: the language is only known later. */
export const t = (): Messages => current

export function setLanguage(language: Language): void {
  current = LANGUAGES[language]
}

/** `wish` is the plugin's own setting, `hints` are the app's language setting and the system locale, in that order. */
export function languageFrom(wish: unknown, hints: readonly unknown[]): Language {
  if (wish === 'en' || wish === 'de') {
    return wish
  }
  const hint = hints.find((one): one is string => typeof one === 'string' && one.trim() !== '')
  return hint !== undefined && /^\s*(?:de(?:$|[-_])|deutsch|german)/i.test(hint) ? 'de' : 'en'
}
