/**
 * «Automations»: the rules on the first screen, the journal from its link; the alerts
 * behind the «⋯» of the rules screen, in this order (the data sources moved to Settings, the reminders to «Регулярные», Q33).
 */
export type AutomationTab = 'mine' | 'journal' | 'alerts'

export const TAB_ROUTE: Record<AutomationTab, string> = {
  mine: 'automations',
  journal: 'automations-journal',
  alerts: 'automations-alerts',
}

export const MORE_TABS: AutomationTab[] = ['alerts']
