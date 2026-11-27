import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Bell, Clock, Coins, FileWarning, Flag, Inbox, PenLine, ShieldAlert, Workflow } from 'lucide-vue-next'

/** Where a Home to-do leads and its mark (board 459404, «Нужно сделать»). */
export const TODO_ROUTE: Record<TodayTodoKind, RouteLocationRaw> = {
  shortfall: { name: 'money' },
  utility_overdue: { name: 'money' },
  rejected_run: { name: 'automations-journal' },
  unconfirmed_run: { name: 'automations-journal' },
  queued_workflow: { name: 'automations' },
  reminder: { name: 'money-regular', query: { view: 'reminders' } },
  pending_import: { name: 'transactions' },
  points_expire: { name: 'transactions', query: { view: 'bonuses' } },
  insurance_ends: { name: 'money' },
}

export const TODO_ICON: Record<TodayTodoKind, Component> = {
  shortfall: Coins,
  utility_overdue: Flag,
  rejected_run: FileWarning,
  unconfirmed_run: Clock,
  queued_workflow: Workflow,
  reminder: Bell,
  pending_import: Inbox,
  points_expire: PenLine,
  insurance_ends: ShieldAlert,
}

/**
 * What a to-do's `source_id` points to (core: `all_today_todos`): a reminder, the operation an automation booked
 * with an approximate sum, a queued workflow, or the wallet for an import, points, insurance or a utility bill.
 * A shortfall's id may be any agenda item and a rejected run's is a run: no entity, the row only opens.
 */
export function todoEntity(todo: TodayTodo): EntityRef | null {
  if (!todo.source_id) return null
  switch (todo.kind) {
    case 'reminder':
      return { kind: 'reminder', id: todo.source_id }
    case 'unconfirmed_run':
      return { kind: 'tx', id: todo.source_id }
    case 'queued_workflow':
      return { kind: 'workflow', id: todo.source_id }
    case 'pending_import':
    case 'points_expire':
    case 'insurance_ends':
    case 'utility_overdue':
      return { kind: 'store', id: todo.source_id }
    default:
      return null
  }
}
