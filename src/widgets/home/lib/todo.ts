import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import {
  ArrowDownLeft,
  Bell,
  CircleHelp,
  Clock,
  Coins,
  FileWarning,
  Flag,
  Inbox,
  PenLine,
  Percent,
  ShieldAlert,
  Workflow,
} from 'lucide-vue-next'

/** Where a Home to-do leads and its mark (board 459404, «Нужно сделать»). */
export const TODO_ROUTE: Record<TodayTodoKind, RouteLocationRaw> = {
  shortfall: { name: 'money' },
  utility_overdue: { name: 'money-upcoming', query: { view: 'utilities' } },
  rejected_run: { name: 'automations-journal' },
  unconfirmed_run: { name: 'automations-journal' },
  queued_workflow: { name: 'automations' },
  question: { name: 'automations-journal' },
  reminder: { name: 'notifications', query: { view: 'reminders' } },
  pending_import: { name: 'money-operations' },
  points_expire: { name: 'money-operations', query: { view: 'bonuses' } },
  insurance_ends: { name: 'money' },
  interest_check: { name: 'money' },
  distribution: { name: 'automations-journal' },
}

export function todoRoute(todo: TodayTodo): RouteLocationRaw {
  if (todo.kind === 'utility_overdue' && todo.source_id && todo.date) {
    return {
      name: 'money-upcoming',
      query: { view: 'utilities', property: todo.source_id, bill: todo.date.slice(0, 7) },
    }
  }
  return TODO_ROUTE[todo.kind]
}

export const TODO_ICON: Record<TodayTodoKind, Component> = {
  shortfall: Coins,
  utility_overdue: Flag,
  rejected_run: FileWarning,
  unconfirmed_run: Clock,
  queued_workflow: Workflow,
  question: CircleHelp,
  reminder: Bell,
  pending_import: Inbox,
  points_expire: PenLine,
  insurance_ends: ShieldAlert,
  interest_check: Percent,
  distribution: ArrowDownLeft,
}

/**
 * What a to-do's `source_id` points to, as the core names it (`source_kind`): a reminder, an automation (a rejected
 * run's own), the operation an automation booked with an approximate sum, a queued workflow, a wallet, a contact.
 * A utility bill on the agenda has no card: the row only opens its page.
 */
export function todoEntity(todo: TodayTodo): EntityRef | null {
  if (!todo.source_id || !todo.source_kind) return null
  return { kind: todo.source_kind, id: todo.source_id }
}
