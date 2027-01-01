// The band and its overview as the VS Code extension can draw them. Pure drawing without $.
//
// VS Code draws Svg, Button, Link and panes like the desktop app, but has no hover, no absolute
// position, no negative spacing and shows only the label of a Button. So nothing may hide behind
// pointing at it: the next step is a real button, and what the desktop app explains in hover cards
// is in the overview pane. Its chat is often a narrow side bar, so the band wraps instead of clipping.

import type { ElementTable, RenderChildren, RenderElement, RenderSurface } from 'claude-code'

import type { Issue, IssueRow } from '../types'
import { BADGE_HEIGHT, CHIP_HEIGHT, flowBadge, joinedStep, stepIcon } from './badges'
import type { Drawn } from './badges'
import { planRows } from './cards'
import type { Card, Preview } from './cards'
import type { Flow } from './flow'
import type { Commit } from './git'
import { priorityIcon, statusIcon } from './icons'
import { t } from './i18n'
import { codeRuns, cut } from './linear'
import { themed } from './theme'

type Ui = Pick<ElementTable<'vscode'>, 'Box' | 'Text' | 'Button' | 'Link' | 'Svg'>

/** A badge of the band together with what it means. */
export type Mark = { one: Drawn; card: Card }

export type BandModel = {
  ticket: string | null
  url: string | undefined
  issue: Issue | null
  /** Icon in front when there is no loaded ticket; null for none. */
  ticketIcon: Drawn | null
  /** Title next to the badges; with `href` a link. */
  title: string
  titleHref: string | null
  /** Tasks, then pull request, branch and deployment: they sit before the title, as in the desktop app. */
  tasks: readonly Mark[]
  lead: readonly Mark[]
  /** Claude's badges, after the title. */
  own: readonly Mark[]
  flow: Flow
  /** The request for the next step; empty when a click has nothing to insert. */
  prompt: string
  /** Is there a ticket system to list issues from? */
  hasIssues: boolean
  columns: number
}
export type BandActions = { insert: () => unknown; openIssues: () => unknown; openOverview: () => unknown }

/** px per column of the code font and per character of the interface font, on the safe side. */
const COLUMN = 7.2
const CHAR = 7.6
const GAP = 8
/** Padding and border of a button. */
const BUTTON = 18
/** A title narrower than this says nothing: then the actions get their own line. */
const TITLE_MIN = 90

const buttonWidth = (label: string): number => label.length * CHAR + BUTTON + GAP
const widths = (marks: readonly Mark[]): number[] => marks.map(mark => mark.one.width + GAP)
export type BandFit = { lines: 1 | 2; hasTasks: boolean; lead: number; own: number; title: number }

/**
 * At most two lines: the ticket with its badges and the title, then the actions with Claude's badges.
 * When even that is too narrow, Claude's last badges give way, then the tasks, then the last of the Git badges.
 * Everything that is left out is still in the overview. Widths in px, each with its gap.
 */
export function fitBand(columns: number, parts: { front: number; buttons: number; title: number; tasks: readonly number[]; lead: readonly number[]; own: readonly number[] }): BandFit {
  const sum = (list: readonly number[]): number => list.reduce((total, width) => total + width, 0)
  const total = columns * COLUMN
  /** A link cannot end in "…" by itself, so its text is cut to what fits. */
  const chars = (room: number): number => Math.min(60, Math.max(8, Math.floor(room / CHAR)))
  const all = { hasTasks: true, lead: parts.lead.length, own: parts.own.length }
  if (isOneLine(columns, parts.front + parts.buttons + sum(parts.tasks) + sum(parts.lead) + sum(parts.own), parts.title)) {
    return { lines: 1, ...all, title: chars(total - parts.front - parts.buttons - sum(parts.tasks) - sum(parts.lead) - sum(parts.own)) }
  }
  const hasTasks = isOneLine(columns, parts.front + sum(parts.tasks) + sum(parts.lead), parts.title)
  let { lead, own } = all
  // The first one is the pull request with its CI: it stays.
  while (lead > 1 && !isOneLine(columns, parts.front + sum(parts.lead.slice(0, lead)), parts.title)) {
    lead -= 1
  }
  while (own > 0 && parts.buttons + sum(parts.own.slice(0, own)) > total) {
    own -= 1
  }
  const shown = sum(parts.lead.slice(0, lead)) + (hasTasks ? sum(parts.tasks) : 0)
  return { lines: 2, hasTasks, lead, own, title: chars(total - parts.front - shown) }
}

/** One line as long as the title keeps a readable rest; it ends in "…" there. */
export const isOneLine = (columns: number, fixed: number, title: number): boolean => columns * COLUMN - fixed >= Math.min(title * CHAR, TITLE_MIN)

export function drawBand(ui: Ui, model: BandModel, on: BandActions): RenderElement {
  const { Box, Text, Button, Link, Svg } = ui
  const { issue, ticket, url, flow, title } = model
  const say = t()
  const picture = (key: string, one: Drawn, height: number): RenderChildren => (
    <Svg key={key} source={themed(one.source)} alt={one.alt} width={one.width} height={height} />
  )
  const small = (source: string, alt: string): Drawn => ({ source, alt, width: 16 })
  const priority = issue === null ? '' : priorityIcon(issue.priority)
  const before = model.ticketIcon ?? (issue === null || priority === '' ? null : small(priority, `${say.card.priority}: ${say.card.priorities[issue.priority] ?? ''}`))
  const status = issue === null ? null : small(statusIcon(issue), `${say.card.status}: ${issue.status}`)

  const { now, next } = flow
  const canInsert = next !== null && model.prompt !== ''
  // As in the desktop app: what happened is only an icon once there is a next step, the next step has the word.
  const step = now === null ? (next === null || canInsert ? null : flowBadge(next, 'next')) : next === null ? flowBadge(now, 'now') : canInsert ? { ...stepIcon(now), alt: `${say.flow.now}: ${now.hint}` } : joinedStep(now, next)

  const front = (before === null ? 0 : 16 + GAP) + (ticket === null ? 0 : ticket.length * CHAR + GAP) + (status === null ? 0 : 16 + GAP)
  const buttons = (step === null ? 0 : step.width + GAP) + (canInsert ? buttonWidth(next.word) : 0) + (model.hasIssues ? buttonWidth(say.issues.open) : 0) + buttonWidth(say.overview.open)
  const fit = fitBand(model.columns, { front, buttons, title: title.length, tasks: widths(model.tasks), lead: widths(model.lead), own: widths(model.own) })
  const marks = [...(fit.hasTasks ? model.tasks : []), ...model.lead.slice(0, fit.lead)]
  const ownMarks = model.own.slice(0, fit.own).map((mark, index) => picture(`own-${index}`, mark.one, BADGE_HEIGHT))
  const id = ticket === null ? null : <Text bold>{ticket}</Text>
  // VS Code pins every button to the top of its row; in a box of its own it sits in the middle like the badges.
  // dimColor is its quiet look, a gray badge; the default one is loud in the classic design.
  const button = (key: string, label: string, press: () => unknown): RenderChildren => (
    <Box key={`${key}-box`} flexShrink={0}>
      <Button key={key} label={label} dimColor onPress={() => press()} />
    </Box>
  )

  return (
    <Box flexDirection={fit.lines === 1 ? 'row' : 'column'} flexWrap="nowrap" alignItems={fit.lines === 1 ? 'center' : 'stretch'} columnGap={1} rowGap={0.3} width="100%">
      <Box key="ticket" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={1} flexGrow={1} flexShrink={1} minWidth={0}>
        {before === null ? null : picture('before', before, 16)}
        {id === null ? null : <Box key="id" flexShrink={0}>{url === undefined ? id : <Link href={url}>{id}</Link>}</Box>}
        {status === null ? null : picture('status', status, 16)}
        {marks.map((mark, index) => picture(`lead-${index}`, mark.one, BADGE_HEIGHT))}
        {title === '' ? null : (
          <Box key="title" flexShrink={1} minWidth={0}>
            {model.titleHref !== null ? <Link href={model.titleHref}>{cut(title, fit.title)}</Link> : <Text bold={issue !== null} dimColor={issue === null} wrap="truncate">{title}</Text>}
          </Box>
        )}
        {fit.lines === 1 ? ownMarks : null}
      </Box>
      <Box key="flow" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={0.6} flexShrink={0}>
        {step === null ? null : picture('step', step, BADGE_HEIGHT)}
        {canInsert ? button('insert', next.word, on.insert) : null}
        {model.hasIssues ? button('issues', say.issues.open, on.openIssues) : null}
        {button('overview', say.overview.open, on.openOverview)}
        {fit.lines === 2 ? ownMarks : null}
      </Box>
    </Box>
  )
}

export type IssuesModel = {
  /** null: not loaded yet. */
  rows: readonly IssueRow[] | null
  hasMore: boolean
  query: string
  busy: string | null
  error: string | null
  /** Ticket this chat works on. */
  active: string | null
  linkOf: (id: string) => string | undefined
}
export type IssuesActions = { take: (row: IssueRow) => unknown; search: (query: string) => unknown; reload: () => unknown }

/** The tickets beside the chat: what is in progress first, each with a button that hands it to Claude. */
export function drawIssues(ui: Pick<ElementTable<'vscode'>, 'Box' | 'Text' | 'Button' | 'Link' | 'Input'> & Partial<Pick<Ui, 'Svg'>>, model: IssuesModel, on: IssuesActions): RenderElement {
  const { Box, Text, Button, Link, Input, Svg } = ui
  const say = t()
  const icon = (source: string, alt: string): RenderChildren => (Svg === undefined || source === '' ? null : <Svg source={themed(source)} alt={alt} width={16} height={16} />)
  const rows = model.rows ?? []
  const isDone = (row: IssueRow): boolean => ['completed', 'canceled', 'duplicate'].includes(row.statusType)
  const groups: ReadonlyArray<[string, readonly IssueRow[]]> = [
    [say.issues.started, rows.filter(row => row.statusType === 'started')],
    [say.issues.todo, rows.filter(row => row.statusType !== 'started' && !isDone(row))],
    [say.issues.done, rows.filter(isDone)],
  ]
  const line = (row: IssueRow): RenderChildren => {
    const url = model.linkOf(row.id)
    const id = <Text bold={row.id === model.active}>{row.id}</Text>
    return (
      <Box key={`row-${row.id}`} flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={1}>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
            {icon(statusIcon(row), `${say.card.status}: ${row.status}`)}
            {url === undefined ? id : <Link href={url}>{id}</Link>}
            <Text dimColor>{row.status}</Text>
            {icon(priorityIcon(row.priority), `${say.card.priority}: ${say.card.priorities[row.priority] ?? ''}`)}
          </Box>
          <Text bold={row.id === model.active}>{row.title}</Text>
        </Box>
        <Box flexShrink={0}>
          <Button key={`take-${row.id}`} label={say.issues.take} dimColor onPress={() => on.take(row)} />
        </Box>
      </Box>
    )
  }
  return (
    <Box flexDirection="column" rowGap={1}>
      <Input key="search" label={say.panel.search} placeholder={say.panel.searchHint} submitLabel={say.panel.searchSubmit} onSubmit={value => { void on.search(value) }} />
      <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
        <Text bold>{model.query === '' ? say.panel.mine : say.panel.results(model.query)}</Text>
        {model.query === '' ? null : <Box flexShrink={0}><Button key="mine" label={say.issues.all} dimColor onPress={() => on.search('')} /></Box>}
        <Box flexShrink={0}><Button key="reload" label={say.panel.reload} dimColor onPress={() => on.reload()} /></Box>
      </Box>
      {model.busy !== null ? <Text dimColor>{model.busy}</Text> : model.error !== null ? <Text color="error">{model.error}</Text> : null}
      {model.busy === null && model.error === null && model.rows !== null && rows.length === 0 ? <Text dimColor>{model.query === '' ? say.panel.noneAssigned : say.panel.nothingFound}</Text> : null}
      {rows.length === 0 ? null : <Text dimColor>{say.issues.hint}</Text>}
      {groups.map(([name, list]) =>
        list.length === 0 ? null : (
          <Box key={name} flexDirection="column" rowGap={0.6}>
            <Text bold dimColor>{`${name} (${list.length})`}</Text>
            {list.map(line)}
          </Box>
        ),
      )}
      {model.hasMore ? <Text dimColor>{say.issues.more}</Text> : null}
    </Box>
  )
}

export type OverviewModel = {
  step: Card
  /** Label of the button that inserts the request of `step`; null when there is none. */
  insert: string | null
  preview: Preview | null
  /** Says what is known about the ticket while there is no preview; null when tickets do not matter here. */
  ticket: Card | null
  marks: readonly Mark[]
  commit: Commit | null
  /** The hash was copied a moment ago. */
  isCopied: boolean
}
export type OverviewActions = { insert: () => unknown; copy: (surface: RenderSurface) => unknown; /** Edits the ticket in the panel; null where that is not possible. */ openTicket: (() => unknown) | null }

/** Everything the desktop app shows in hover cards, one below the other. */
export function drawOverview(ui: Pick<Ui, 'Box' | 'Text' | 'Button' | 'Link'> & Partial<Pick<Ui, 'Svg'>>, model: OverviewModel, on: OverviewActions): RenderElement {
  const { Box, Text, Button, Link, Svg } = ui
  const { step, preview, commit } = model
  const say = t()
  const picture = (source: string, alt: string, width: number, height: number): RenderChildren =>
    Svg === undefined || source === '' ? null : <Svg source={themed(source)} alt={alt} width={width} height={height} />

  /** Preview text with its inline code in the monospaced face. Here, because Text only exists once `ui` is known. */
  const runs = (text: string): RenderChildren =>
    codeRuns(text).map((part, index) => (part.code ? <Text key={`code-${index}`} mono>{part.text}</Text> : part.text))
  const centered = (button: RenderChildren): RenderChildren => <Box flexShrink={0}>{button}</Box>
  const section = (part: Card['sections'][number]): RenderChildren => (
    <Box flexDirection="row" alignItems="flex-start" columnGap={1}>
      <Box flexShrink={0}>{picture(part.icon, '', 24, 20)}</Box>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
          <Text bold>{part.title}</Text>
          <Text dimColor>{part.tag}</Text>
        </Box>
        {part.text === undefined ? null : <Text dimColor>{part.text}</Text>}
      </Box>
    </Box>
  )
  const plan = (items: NonNullable<Card['plan']>): RenderChildren => {
    const { rows, before, after } = planRows(items)
    const sign = { done: '✓', active: '▸', pending: '○' }
    return (
      <Box flexDirection="column">
        {before === 0 ? null : <Text dimColor>{say.card.more(before)}</Text>}
        {rows.map(item => (
          <Text bold={item.state === 'active'} dimColor={item.state !== 'active'}>{`${sign[item.state]} ${item.text}`}</Text>
        ))}
        {after === 0 ? null : <Text dimColor>{say.card.more(after)}</Text>}
      </Box>
    )
  }
  const card = (key: string, one: Card): RenderChildren => (
    <Box key={key} flexDirection="column" rowGap={0.4}>
      {one.sections.map(section)}
      {one.plan === undefined ? null : plan(one.plan)}
      {one.link === undefined ? null : <Link href={one.link.href}>{one.link.label}</Link>}
    </Box>
  )

  return (
    <Box flexDirection="column" rowGap={1}>
      {step.sections.length === 0 ? null : card('step', step)}
      {model.insert === null || step.click === undefined ? null : (
        <Box key="request" flexDirection="column" alignItems="flex-start" rowGap={0.4}>
          <Text>{step.click.text}</Text>
          {step.click.detail === undefined ? null : <Text dimColor>{step.click.detail}</Text>}
          <Button key="insert" label={model.insert} variant="primary" onPress={() => on.insert()} />
        </Box>
      )}
      {preview === null ? null : (
        <Box key="preview" flexDirection="column" alignItems="flex-start" rowGap={0.5}>
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
            {picture(preview.head.priority, say.card.priority, 16, 16)}
            <Text dimColor>{preview.head.id}</Text>
            {picture(preview.head.status.source, preview.head.status.alt, preview.head.status.width, 17)}
          </Box>
          <Text bold>{preview.title}</Text>
          <Box flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={0.3}>
            {preview.chips.map(chip => picture(chip.source, chip.alt, chip.width, CHIP_HEIGHT))}
          </Box>
          {preview.description === '' ? null : <Text dimColor>{runs(preview.description)}</Text>}
          {preview.comment === null ? null : (
            <Box flexDirection="column">
              <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
                {picture(preview.comment.avatar, '', 16, 16)}
                <Text bold>{preview.comment.author}</Text>
                <Text dimColor>{preview.comment.when}</Text>
              </Box>
              <Text dimColor>{runs(preview.comment.text)}</Text>
            </Box>
          )}
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2} rowGap={0.3}>
            {on.openTicket === null ? null : centered(<Button key="ticket-open" label={say.overview.openTicket} dimColor onPress={() => on.openTicket?.()} />)}
            {preview.url === '' ? null : <Link href={preview.url}>{say.card.openOn(preview.host)}</Link>}
          </Box>
        </Box>
      )}
      {preview !== null || model.ticket === null ? null : card('ticket', model.ticket)}
      {model.marks.map((mark, index) => card(`mark-${index}`, mark.card))}
      {commit === null ? null : (
        <Box key="commit" flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2} rowGap={0.3}>
          <Text>{`Commit ${commit.short}`}</Text>
          {centered(<Button key="copy-sha" label={model.isCopied ? say.card.copied : say.card.copyHash} dimColor onPress={press => on.copy(press.surface)} />)}
          {commit.url === null || commit.host === null ? null : <Link href={commit.url}>{say.card.openOn(commit.host)}</Link>}
        </Box>
      )}
    </Box>
  )
}
