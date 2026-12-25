import type { LocationQuery } from 'vue-router'

/**
 * The pages of «Бюджет» (budget v2, D1): the month, the journal, «Скоро» and the review, each a
 * route of its own. The i18n key of a page is `budgetTabs.<id>`. A desktop lists them under
 * «Бюджет» in the sidebar; a phone, and a sidebar folded to icons, gets them as the one tab row over the page.
 */
export const BUDGET_TABS = [
  { id: 'month', name: 'money' },
  { id: 'operations', name: 'money-operations' },
  { id: 'upcoming', name: 'money-upcoming' },
  { id: 'review', name: 'money-review' },
] as const

/** Whether a route is one of the tabs: only there the strip is drawn (a category, a goal or the taxes are pages under them). */
export function isBudgetTab(name: unknown): boolean {
  return BUDGET_TABS.some((tab) => tab.name === name)
}

/** What the next tab keeps of the address: the month (the month and the review read `?month=`). */
export function tabQuery(query: LocationQuery): LocationQuery {
  return typeof query.month === 'string' ? { month: query.month } : {}
}

/** Whether the tab row is drawn: on a page of the section, while the sidebar does not list the pages itself. */
export function stripShown(name: unknown, phone: boolean, sidebarOpen: boolean): boolean {
  return isBudgetTab(name) && (phone || !sidebarOpen)
}
