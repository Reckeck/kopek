import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/automations').then((module) => module[name as keyof typeof module])

/** «Automations»: the rules first; the journal, schemes, reminders, alerts, sources, a rule, a source and the templates each under its own title. */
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
        path: 'workflows',
        name: 'automations-workflows',
        component: page('AutomationsWorkflows'),
        meta: { i18n: 'automations.tab.workflows' },
      },
      {
        path: 'reminders',
        name: 'automations-reminders',
        component: page('AutomationsReminders'),
        meta: { i18n: 'automations.tab.reminders' },
      },
      {
        path: 'alerts',
        name: 'automations-alerts',
        component: page('AutomationsAlerts'),
        meta: { i18n: 'automations.tab.alerts' },
      },
      {
        path: 'sources',
        name: 'automations-sources',
        component: page('AutomationsSources'),
        meta: { i18n: 'automations.tab.sources' },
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
      {
        path: 'templates',
        name: 'automations-templates',
        component: page('AutomationsTemplates'),
        meta: { i18n: 'automations.templates.title' },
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
