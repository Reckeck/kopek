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
          // «Операции» (boards 438602, 375046; budget rework W2: the second tab of «Бюджет»): the list, the calendar, the
          // bonuses and the crypto module's operations are its `?view=` (Q33/Q49).
          path: 'operations',
          name: 'money-operations',
          component: () => import('@/pages/transactions').then((page) => page.TransactionsSection),
          meta: { i18n: 'nav.transactions', group: 'operations' },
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
          // «Отчёты» (mockup budget sub-menus): flow, year, categories, compare and inflation, the tab in `:kind`; the month stays in `?month=`.
          path: 'reports/:kind?',
          name: 'money-reports',
          component: () => import('@/pages/money').then((page) => page.MoneyReports),
          meta: { i18n: 'budgetReports.title', group: 'month' },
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
          // «Категории» (boards 528789, 994844; the rules live in a category's panel): Settings › «Категории» leads here; it sits in the Budget.
          path: 'categories',
          name: 'money-categories',
          component: () => import('@/pages/categories').then((page) => page.CategoriesPage),
          meta: { i18n: 'categoriesScreen.title', group: 'categories' },
        },
        {
          // «Налоги» (boards «Tax board»; v35-q11): the Budget's tax board for entrepreneurs.
          path: 'taxes',
          name: 'money-taxes',
          component: () => import('@/pages/taxes').then((page) => page.TaxesPage),
          meta: { i18n: 'taxBoard.title', group: 'taxes' },
        },
        {
          // «Сроки» (board «Tax calendar»): «Налоги › Ближайшие сроки › Календарь».
          path: 'taxes/calendar',
          name: 'money-tax-calendar',
          component: () => import('@/pages/taxes').then((page) => page.TaxCalendarPage),
          meta: { i18n: 'taxCalendar.title', group: 'taxes' },
        },
        {
          // «Резерв на налоги» (board «Tax reserve»): «Налоги › Отложено на налоги › Открыть».
          path: 'taxes/reserve',
          name: 'money-tax-reserve',
          component: () => import('@/pages/taxes').then((page) => page.TaxReservePage),
          meta: { i18n: 'taxReserve.title', group: 'taxes' },
        },
        {
          // «Экспорт для налоговой» (boards «Tax export — *», «Export history»): «Налоги › Экспорт для налоговой».
          path: 'taxes/export',
          name: 'money-tax-export',
          component: () => import('@/pages/taxes').then((page) => page.TaxExportPage),
          meta: { i18n: 'taxExport.title', group: 'taxes' },
        },
        {
          // «3-НДФЛ · пакет» (board «Tax export — personal pack»): «Экспорт › Личное».
          path: 'taxes/personal',
          name: 'money-tax-personal',
          component: () => import('@/pages/taxes').then((page) => page.TaxPersonalPage),
          meta: { i18n: 'taxPersonal.title', group: 'taxes' },
        },
        {
          // «Зарубежные счета» (board «Tax export — foreign accounts»): the pack's row and the report reminder.
          path: 'taxes/foreign',
          name: 'money-tax-foreign',
          component: () => import('@/pages/taxes').then((page) => page.TaxForeignPage),
          meta: { i18n: 'taxForeign.title', group: 'taxes' },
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
