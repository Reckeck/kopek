import type { RouteRecordRaw } from 'vue-router'

/**
 * The `money` address: the Budget routes inside the `MoneySection` frame (the same names as the budget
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
          // A goal (boards 529264, 995356): «Бюджет › Цели» and every link to a goal lead here; titled by the goal.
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
          meta: { i18n: 'money.tab.where', group: 'where' },
        },
        {
          // «Регулярные» (boards 481915, 1028828, 483684): the repeats, the subscriptions and the utilities' bill; the
          // calendar, the utilities and the reminders are its `?view=` (Q33).
          path: 'regular',
          name: 'money-regular',
          component: () => import('@/pages/regular').then((page) => page.RegularPage),
          meta: { i18n: 'regularScreen.title', group: 'plan' },
        },
        {
          // «Здоровье» never got a screen of its own (Q33). The route stays only because the backend's notices link to it
          // by name (`crates/base/src/routes.rs`, MONEY_HEALTH): it opens the Budget page.
          path: 'health',
          name: 'money-health',
          redirect: (to) => ({ name: 'money', query: to.query, hash: to.hash }),
        },
        {
          // «Категории» (boards 528789, 994844; the rules live in a category's panel): Settings › «Категории» leads here; it sits in the Budget.
          path: 'categories',
          name: 'money-categories',
          component: () => import('@/pages/categories').then((page) => page.CategoriesPage),
          meta: { i18n: 'categoriesScreen.title', group: 'categories' },
        },
      ],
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
