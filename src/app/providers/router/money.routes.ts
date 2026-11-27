import type { RouteRecordRaw } from 'vue-router'

import { routePlaceholder } from './route-placeholder'

/**
 * The `money` address: the nine Budget routes inside the `MoneySection` frame (the same names as the budget
 * section in `NAV_SECTIONS`; the landing is the month, as on board 439638), then the Capital and People screens that keep
 * their `money/…` addresses but sit outside the frame.
 */
export const moneyRoutes: RouteRecordRaw = {
  path: 'money',
  children: [
    {
      path: '',
      component: () => import('@/pages/money').then((page) => page.MoneySection),
      children: [
        {
          path: '',
          name: 'money',
          component: () => import('@/pages/money').then((page) => page.MoneyMonth),
          meta: { i18n: 'nav.section.budget', group: 'month' },
        },
        {
          path: 'month',
          name: 'money-month',
          component: () => import('@/pages/money').then((page) => page.MoneyMonth),
          meta: { i18n: 'nav.section.budget', group: 'month' },
        },
        {
          path: 'plan',
          name: 'money-plan',
          component: () => import('@/pages/money').then((page) => page.MoneyPlan),
          meta: { i18n: 'nav.section.budget', group: 'plan' },
        },
        {
          // «Темп месяца» (boards 475205, 996696): the month's summary leads here.
          path: 'pace',
          name: 'money-pace',
          component: () => import('@/pages/money').then((page) => page.MoneyPace),
          meta: { i18n: 'budgetPace.title', group: 'month' },
        },
        {
          // A category's month (boards 475463, 476072): a category row of the month leads here; titled by the category.
          path: 'category/:key',
          name: 'money-category',
          component: () => import('@/pages/money').then((page) => page.MoneyCategory),
          meta: { i18n: 'nav.section.budget', group: 'month' },
        },
        {
          // A goal (boards 529264, 995356): «План › Цели» and every link to a goal lead here; titled by the goal.
          path: 'goal/:id',
          name: 'money-goal',
          component: () => import('@/pages/money').then((page) => page.MoneyGoal),
          meta: { i18n: 'nav.section.budget', group: 'plan' },
        },
        {
          // «Куда делись» (board 450765): the month's income and where it went, own transfers apart.
          path: 'where',
          name: 'money-where',
          component: () => import('@/pages/money').then((page) => page.MoneyWhere),
          meta: { i18n: 'nav.section.budget', group: 'where' },
        },
        {
          path: 'calculator',
          name: 'money-calculator',
          component: () => import('@/pages/money').then((page) => page.MoneyCalculator),
          meta: { i18n: 'nav.section.budget', group: 'calculator' },
        },
        {
          path: 'health',
          name: 'money-health',
          component: routePlaceholder,
          meta: { i18n: 'nav.section.budget', group: 'health' },
        },
      ],
    },
    {
      path: 'wealth',
      name: 'money-wealth',
      component: () => import('@/pages/money').then((page) => page.MoneyWealth),
      meta: { i18n: 'nav.money', group: 'wealth' },
    },
    {
      path: 'investments',
      name: 'money-investments',
      component: () => import('@/pages/money').then((page) => page.MoneyInvestments),
      meta: { i18n: 'nav.money', group: 'investments' },
    },
    {
      // All shared events: the «События» card of «Люди» for every event (no board of its own).
      path: 'together',
      name: 'money-together',
      component: () => import('@/pages/shared-event').then((page) => page.SharedEvents),
      meta: { i18n: 'eventScreen.list.title', group: 'together' },
    },
    {
      // A shared event (board 850508): «Люди › События › строка»; the bar names the event.
      path: 'together/:id',
      name: 'money-together-event',
      component: () => import('@/pages/shared-event').then((page) => page.SharedEventPage),
      meta: { i18n: 'eventScreen.list.title', group: 'together', tab: 'money-together' },
    },
  ],
}
