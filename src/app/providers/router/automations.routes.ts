import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/automations').then((module) => module[name as keyof typeof module])

/**
 * «Automations» = «Правила и схемы» (Q33): the rules and the schemes on one page, the templates a sheet of it; the journal,
 * the alerts, a rule and a source each under its own title. The reminders and the sources left for «Регулярные» and Settings.
 */
export const automationsRoutes: RouteRecordRaw[] = [
  {
    path: 'automations',
    component: page('AutomationsSection'),
    children: [
      {
        path: '',
        name: 'automations',
        component: page('AutomationsMine'),
        meta: { i18n: 'nav.automations' },
      },
      {
        path: 'journal',
        name: 'automations-journal',
        component: page('AutomationsJournal'),
        meta: { i18n: 'automations.tab.journal' },
      },
      {
        // The reminders are a view of «Регулярные» since Q33. Kept only for the backend's notices (`routes.rs`,
        // AUTOMATIONS_REMINDERS), which link by name.
        path: 'reminders',
        name: 'automations-reminders',
        redirect: (to) => ({ name: 'money-regular', query: { ...to.query, view: 'reminders' }, hash: to.hash }),
      },
      {
        path: 'alerts',
        name: 'automations-alerts',
        component: page('AutomationsAlerts'),
        meta: { i18n: 'automations.tab.alerts' },
      },
      {
        // The data sources live in Settings › «Источники данных» since Q33. Kept only for the backend's links by name
        // (`routes.rs`, AUTOMATIONS_SOURCES).
        path: 'sources',
        name: 'automations-sources',
        redirect: (to) => ({ name: 'settings', query: { ...to.query, section: 'sources' }, hash: to.hash }),
      },
      {
        path: 'sources/:id',
        name: 'automation-source',
        component: page('AutomationsSource'),
        meta: { i18n: 'sources.editor.title' },
      },
      {
        path: 'rule/:id?',
        name: 'automation-rule',
        component: page('AutomationRule'),
        meta: { i18n: 'rule.title' },
      },
    ],
  },
  {
    path: 'automations/workflows/new',
    name: 'workflow-new',
    component: page('WorkflowEdit'),
    meta: { i18n: 'nav.automations', fullscreen: true },
  },
  {
    path: 'automations/workflows/:id',
    name: 'workflow-edit',
    component: page('WorkflowEdit'),
    meta: { i18n: 'nav.automations', fullscreen: true },
  },
]
