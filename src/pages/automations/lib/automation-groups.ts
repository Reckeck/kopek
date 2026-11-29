/**
 * The groups of «Автоматизации» (spec automations-manager, «List»): what books money on a schedule, what fires on an
 * event, what only reminds or alerts, and the hand-built schemes. `list_my_automations` names no trigger kind, so a
 * builder scheme with a next run (`next_at`) counts as a schedule, one without as an event (a scheme that only
 * notifies goes with the reminders); a hand-built node scheme is «Продвинутые» whatever it does.
 */
export type AutomationGroupId = 'money' | 'event' | 'notify' | 'advanced'

export const AUTOMATION_GROUPS: readonly AutomationGroupId[] = ['money', 'event', 'notify', 'advanced']

export function groupOf(item: MineItem, handSchemes: ReadonlySet<string>): AutomationGroupId {
  if (item.kind === 'repeat') return 'money'
  if (item.kind === 'reminder' || item.kind === 'alert') return 'notify'
  if (handSchemes.has(item.id)) return 'advanced'
  if (item.notifies) return 'notify'
  return item.next_at ? 'money' : 'event'
}

/** The rows of each group in the list's order; a group without rows is left out. */
export function groupAutomations<Row extends { item: MineItem }>(
  rows: readonly Row[],
  handSchemes: ReadonlySet<string>,
): { id: AutomationGroupId; rows: Row[] }[] {
  const groups = new Map<AutomationGroupId, Row[]>(AUTOMATION_GROUPS.map((id) => [id, []]))
  for (const row of rows) groups.get(groupOf(row.item, handSchemes))?.push(row)
  return AUTOMATION_GROUPS.flatMap((id) => {
    const grouped = groups.get(id) ?? []
    return grouped.length ? [{ id, rows: grouped }] : []
  })
}
