import type { RouteRecordRaw } from 'vue-router'

import { routePlaceholder } from './route-placeholder'

/**
 * The `money` address: the thirteen Budget routes inside the `MoneySection` frame (the same names as the budget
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
          // «Регулярные» (boards 481915, 1028828, 483684): the repeats, the subscriptions and the utilities' bill.
          path: 'regular',
          name: 'money-regular',
          component: () => import('@/pages/regular').then((page) => page.RegularPage),
          meta: { i18n: 'regularScreen.title', group: 'plan' },
        },
        {
          // «Коммунальные» (boards 482279, 1029216): a property's bill, meters and fixed items.
          path: 'regular/utilities',
          name: 'money-utilities',
          component: () => import('@/pages/regular').then((page) => page.UtilitiesPage),
          meta: { i18n: 'utilitiesScreen.title', group: 'plan' },
        },
        {
          // «Календарь платежей» (boards 478478, 1032584): the month's payments and income by day.
          path: 'regular/calendar',
          name: 'money-payments-calendar',
          component: () => import('@/pages/regular').then((page) => page.PaymentsCalendarPage),
          meta: { i18n: 'paymentsCalendar.title', group: 'plan' },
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
        {
          // «Категории и правила» (boards 528789, 994844): Settings › «Категории» leads here; it sits in the Budget.
          path: 'categories',
          name: 'money-categories',
          component: () => import('@/pages/categories').then((page) => page.CategoriesPage),
          meta: { i18n: 'categoriesScreen.title', group: 'categories' },
        },
      ],
    },
    {
      // «Капитал» (boards 441287, 441799): the top of the Capital section.
      path: 'wealth',
      name: 'money-wealth',
      component: () => import('@/pages/stores').then((page) => page.CapitalPage),
      meta: { i18n: 'nav.section.capital', group: 'wealth' },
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
