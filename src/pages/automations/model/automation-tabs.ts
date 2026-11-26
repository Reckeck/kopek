/**
 * «Automations»: the rules on the first screen, the journal from its link; schemes, reminders,
 * alerts and sources behind the «⋯» of the rules screen, in this order.
 */
export type AutomationTab = 'mine' | 'journal' | 'workflows' | 'reminders' | 'alerts' | 'sources'

export const TAB_ROUTE: Record<AutomationTab, string> = {
  mine: 'automations',
  journal: 'automations-journal',
  workflows: 'automations-workflows',
  reminders: 'automations-reminders',
  alerts: 'automations-alerts',
  sources: 'automations-sources',
}

export const MORE_TABS: AutomationTab[] = ['workflows', 'reminders', 'alerts', 'sources']
