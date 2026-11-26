import type { Component } from 'vue'
import { Bell, Clock, Coins, FileWarning, Flag, Inbox, PenLine, ShieldAlert, Workflow } from 'lucide-vue-next'

/** Where a Home to-do leads and its mark (board 459404, «Нужно сделать»). */
export const TODO_ROUTE: Record<TodayTodoKind, string> = {
  shortfall: 'money-plan',
  utility_overdue: 'money-plan',
  rejected_run: 'automations-journal',
  unconfirmed_run: 'automations-journal',
  queued_workflow: 'automations-workflows',
  reminder: 'automations-reminders',
  pending_import: 'transactions',
  points_expire: 'transactions-bonuses',
  insurance_ends: 'money-plan',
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
