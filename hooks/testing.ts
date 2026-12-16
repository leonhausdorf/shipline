// Settings the tests run with. All names are made up.

import { setLanguage } from './i18n'
import { configure, setWorkspace } from './track'

const options = {
  tickets: 'on',
  linear_teams: 'ABC, WEB, OPS',
  ticket_prefixes: 'SHOPWEB, PORTAL',
  notes_tools: 'mcp__basic-memory__write_note, mcp__basic-memory__edit_note',
}
export const GERMAN = { options: { ...options, language: 'de' } }
export const ENGLISH = { options: { ...options, language: 'en' } }

/** For rules a test calls without the plugin. */
export function useSettings(one: typeof GERMAN): void {
  configure(one.options)
  setLanguage(one.options.language === 'de' ? 'de' : 'en')
  setWorkspace('https://linear.app/acme')
}
