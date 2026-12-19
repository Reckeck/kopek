import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/automations').then((module) => module[name as keyof typeof module])

/**
 * «Automations» = «Правила и схемы» (Q33): the rules and the schemes on one page, the templates a sheet of it; the journal,
 * a rule and a source each under its own title. The reminders and the price alerts live in «Уведомления», the sources in Settings.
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
