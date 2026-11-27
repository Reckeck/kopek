import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/tools').then((module) => module[name as keyof typeof module])

/**
 * «Инструменты» (owner, 27.11): the profile menu's tools on a page of their own — the savings calculator, the currency
 * converter and the followed rates; each opens its screen under «Инструменты › …». The calculator keeps its route
 * name, so the links to a scenario stay; its old `money/calculator` address redirects here.
 */
export const toolsRoutes: RouteRecordRaw[] = [
  {
    path: 'tools',
    name: 'tools',
    component: page('ToolsPage'),
    meta: { i18n: 'tools.title' },
  },
  {
    path: 'tools/calculator',
    name: 'money-calculator',
    component: () => import('@/pages/money').then((module) => module.MoneyCalculator),
    meta: { i18n: 'tools.calculator' },
  },
  {
    path: 'tools/converter',
    name: 'tools-converter',
    component: page('ConverterPage'),
    meta: { i18n: 'tools.converter' },
  },
  { path: 'money/calculator', redirect: (to) => ({ name: 'money-calculator', query: to.query, hash: to.hash }) },
]
