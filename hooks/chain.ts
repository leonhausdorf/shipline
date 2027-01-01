// Everything that is left until the pull request, as one request. Pure rules without $.

import type { Progress } from '../types'
import { t } from './i18n'
import type { StepKind, View } from './layout'

export type Chain = {
  /** Short for the button. */
  word: string
  /** The open steps in their order, `ticket` for finding or creating one. */
  steps: ReadonlyArray<Exclude<StepKind, 'merge'> | 'ticket'>
  prompt: string
}

/**
 * null: nothing to bundle. There have to be two open steps, one of them the push, and no problem:
 * a failed step, a conflict or a closed pull request is solved on its own first.
 * The merge is never part of it.
 */
export function chainOf(view: View, progress: Progress): Chain | null {
  if (view.isIdle || view.isComplete || view.steps.some(step => step.state === 'failed')) {
    return null
  }
  const open = view.steps.flatMap(step => (step.kind !== 'merge' && (step.state === 'open' || step.state === 'stale') ? [step.kind] : []))
  const steps = [...(view.isTicketMissing ? (['ticket'] as const) : []), ...open]
  if (!open.includes('push') || steps.length < 2) {
    return null
  }
  const say = t().chain
  const needsPr = progress.pr === null || progress.pr.state === 'merged'
  const word = needsPr ? say.toPr : say.toPush
  const list = steps.map((kind, index) => `${index + 1}. ${kind === 'push' && needsPr ? say.step.pr : say.step[kind]}`)
  return { word, steps, prompt: [needsPr ? say.introPr : say.introPush, ...list, say.stop].join('\n') }
}
