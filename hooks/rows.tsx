// A list of tickets as the picker, the sub-issues and the Issues pane show it. Pure drawing without $.

import type { ElementTable, RenderChildren } from 'claude-code'

import type { IssueRow } from '../types'
import { t } from './i18n'
import { priorityIcon, statusIcon } from './icons'
import type { Spacing } from './space'
import { themed } from './theme'

type Ui = Pick<ElementTable<'vscode'>, 'Box' | 'Text' | 'Button' | 'Link'> & Partial<Pick<ElementTable<'vscode'>, 'Svg'>>

export type RowsModel = {
  /** Ticket this chat works on. */
  active: string | null
  linkOf: (id: string) => string | undefined
  /** Word on the button of each row, and the start of its key. */
  label: string
  prefix: string
  gap: Spacing
}

const isDone = (row: IssueRow): boolean => ['completed', 'canceled', 'duplicate'].includes(row.statusType)

/** One ticket: icon, number, status and priority above the title, its button on the right. Without Svg the priority is a word. */
export function drawRow(ui: Ui, row: IssueRow, model: RowsModel, take: (row: IssueRow) => unknown): RenderChildren {
  const { Box, Text, Button, Link, Svg } = ui
  const say = t().card
  const icon = (source: string, alt: string): RenderChildren => (Svg === undefined || source === '' ? null : <Svg source={themed(source)} alt={alt} width={16} height={16} />)
  const url = model.linkOf(row.id)
  const id = <Text bold={row.id === model.active}>{row.id}</Text>
  const priority = say.priorities[row.priority] ?? ''
  return (
    <Box key={`row-${row.id}`} flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={model.gap.across.near}>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={model.gap.across.near}>
          {icon(statusIcon(row), `${say.status}: ${row.status}`)}
          {url === undefined ? id : <Link href={url}>{id}</Link>}
          <Text dimColor>{Svg === undefined && row.priority !== 0 ? `${row.status}, ${priority}` : row.status}</Text>
          {icon(priorityIcon(row.priority), `${say.priority}: ${priority}`)}
        </Box>
        <Text bold={row.id === model.active}>{row.title}</Text>
      </Box>
      <Box flexShrink={0}>
        <Button key={`${model.prefix}-${row.id}`} label={model.label} dimColor onPress={() => take(row)} />
      </Box>
    </Box>
  )
}

/** The list in groups: in progress, open, done. Empty groups drop out. */
export function drawRows(ui: Ui, rows: readonly IssueRow[], model: RowsModel, take: (row: IssueRow) => unknown): RenderChildren[] {
  const { Box, Text } = ui
  const say = t().issues
  const groups: ReadonlyArray<[string, readonly IssueRow[]]> = [
    [say.started, rows.filter(row => row.statusType === 'started')],
    [say.todo, rows.filter(row => row.statusType !== 'started' && !isDone(row))],
    [say.done, rows.filter(isDone)],
  ]
  return groups.map(([name, list]) =>
    list.length === 0 ? null : (
      <Box key={name} flexDirection="column" rowGap={model.gap.down.entry}>
        <Text bold dimColor>{`${name} (${list.length})`}</Text>
        {list.map(row => drawRow(ui, row, model, take))}
      </Box>
    ),
  )
}
