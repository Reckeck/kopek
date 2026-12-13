import type { BadgeVariant } from '@/shared/ui/badge'

type Translate = (key: string, params?: Record<string, unknown>) => string
type Has = (key: string) => boolean

/** Lines shown at first and added per «Показать ещё» (rule 13 of the UI skill: a long list is not drawn whole). */
export const JOURNAL_PAGE = 50

export const KIND_TONE: Readonly<Record<AgentJournalKind, BadgeVariant>> = {
  change: 'default',
  read: 'neutral',
  refused: 'destructive',
}

/** The result in words: a change's `applied`/`rolled_back`/`refused`, a read's `ok`, or a refusal's code. */
export function resultLabel(line: AgentJournalEntryView, t: Translate, te: Has): string {
  const key = `agents.journal.result.${line.result}`
  if (te(key)) return t(key)
  return te(`errors.${line.result}`) ? t(`errors.${line.result}`) : line.result
}

/** «+1 ~2 −3» for a change; empty for a read or a refusal. */
export function changeCounts(line: AgentJournalEntryView): string {
  if (line.kind !== 'change') return ''
  const parts: string[] = []
  if (line.added > 0) parts.push(`+${line.added}`)
  if (line.changed > 0) parts.push(`~${line.changed}`)
  if (line.removed > 0) parts.push(`−${line.removed}`)
  return parts.join(' ')
}

/** A line's key: kind, agent, command and the first call are unique together. */
export function lineKey(line: AgentJournalEntryView): string {
  return `${line.kind}:${line.agent_id ?? 'owner'}:${line.command}:${line.at}`
}

/** «Отменить» asks first for a change that removed records or touched more than one; a single change goes at once. */
export function undoNeedsConfirm(line: AgentJournalEntryView): boolean {
  return line.removed > 0 || line.added + line.changed + line.removed > 1
}
