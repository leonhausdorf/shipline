// Dynamic part of the band: Claude's badges, the suggested action and the plan. Pure rules without $.

import type { Badge, BadgeIcon, BadgeTone, Live, PlanItem } from '../types'
import { cut } from './linear'

export const BADGE_ICONS: readonly BadgeIcon[] = ['deploy', 'agents', 'test', 'bug', 'wait', 'review', 'search', 'data', 'security', 'design', 'doc', 'alert']
export const BADGE_TONES: readonly BadgeTone[] = ['neutral', 'info', 'success', 'warning', 'danger']
export const LABEL_MAX = 18
export const NO_LIVE: Live = { badges: [], next: null, plan: [], running: null }

export const BAND_TOOL = 'mcp__shipline__band'
export const BAND_SPEC = {
  name: 'band',
  // Always visible: behind tool search Claude would never think of it.
  isDeferred: false,
  description:
    'Sets up to two badges and the suggested next action in the band above the user\'s prompt. ' +
    'Use it when something changes that the user should know at a glance and the band cannot know by itself, ' +
    'e.g. "3 agents", "2 findings", "Waiting for DNS". Write labels in the language you speak with the user. ' +
    'Do not report: ticket, status, priority, PR, CI, tests, commit, push, plan progress and deployments on Laravel Cloud or GitHub; the band shows those on its own. ' +
    'Do not call it at every step, only when something really changes. A badge is a keyword, not a sentence. Put a count first ("3 agents"), then the band shows just icon and number. ' +
    'Use the icon deploy only for platforms the band does not know; it sits on the left next to the PR as a rocket without text, the label is its tooltip, and tone gives the state: info running, success finished, danger failed. ' +
    'next.prompt becomes a draft in the prompt box when clicked, so word it from the user\'s point of view. ' +
    'Each call replaces the one before, an empty call clears the band. Everything disappears with the user\'s next message.',
  inputSchema: {
    type: 'object',
    properties: {
      badges: {
        type: 'array',
        maxItems: 2,
        items: {
          type: 'object',
          properties: {
            icon: { type: 'string', enum: [...BADGE_ICONS] },
            label: { type: 'string', maxLength: LABEL_MAX },
            tone: { type: 'string', enum: [...BADGE_TONES], description: 'neutral normally; warning and danger only when the user should step in' },
          },
          required: ['icon', 'label'],
        },
      },
      next: {
        type: 'object',
        properties: { label: { type: 'string', maxLength: LABEL_MAX }, prompt: { type: 'string' } },
        required: ['label', 'prompt'],
      },
    },
  },
}

function line(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/** Claude's input limited to what the band can draw. Unknown values become neutral, extras are dropped. */
export function liveFrom(input: Readonly<Record<string, unknown>>): Pick<Live, 'badges' | 'next'> {
  const badges: Badge[] = (Array.isArray(input.badges) ? (input.badges as Array<Record<string, unknown> | null>) : [])
    .map(raw => ({
      icon: BADGE_ICONS.find(icon => icon === raw?.icon) ?? 'alert',
      label: cut(line(raw?.label), LABEL_MAX),
      tone: BADGE_TONES.find(tone => tone === raw?.tone) ?? 'neutral',
    }))
    .filter(badge => badge.label !== '')
    .slice(0, 2)
  const raw = input.next as Record<string, unknown> | null | undefined
  const label = cut(line(raw?.label), LABEL_MAX)
  const prompt = typeof raw?.prompt === 'string' ? raw.prompt.trim() : ''
  return { badges, next: label === '' || prompt === '' ? null : { label, prompt } }
}

/** The plan after an update_plan call: items replaces, advance moves forward, done and start set single items. */
export function planAfter(plan: readonly PlanItem[], input: Readonly<Record<string, unknown>>): PlanItem[] {
  if (Array.isArray(input.items)) {
    return (input.items as Array<Record<string, unknown>>).map(item => ({
      text: line(item.content),
      state: item.status === 'completed' ? 'done' : item.status === 'in_progress' ? 'active' : 'pending',
    }))
  }
  const next = plan.map(item => ({ ...item }))
  if (input.advance === true) {
    const active = next.find(item => item.state === 'active')
    if (active !== undefined) {
      active.state = 'done'
    }
    const following = next.find(item => item.state === 'pending')
    if (following !== undefined) {
      following.state = 'active'
    }
    return next
  }
  for (const number of Array.isArray(input.done) ? (input.done as number[]) : []) {
    const item = next[number - 1]
    if (item !== undefined) {
      item.state = 'done'
    }
  }
  const started = typeof input.start === 'number' ? next[input.start - 1] : undefined
  if (started !== undefined) {
    started.state = 'active'
  }
  return next
}
