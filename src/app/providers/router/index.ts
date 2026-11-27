import { watch } from 'vue'
import { type RouteLocationNormalized, createRouter, createWebHistory } from 'vue-router'

import { i18n } from '@/shared/config/i18n'
import { settingsTarget } from '@/shared/lib/settings-link'

import { automationsRoutes } from './automations.routes'
import { cryptoRoutes, guardCryptoModule } from './crypto.routes'
import { moneyRoutes } from './money.routes'
import { settingsRoutes } from './settings.routes'
import { toolsRoutes } from './tools.routes'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/unlock',
      name: 'unlock',
      component: () => import('@/pages/unlock').then((page) => page.Unlock),
      meta: { public: true },
    },
    {
      path: '/',
      component: () => import('@/pages/app-shell').then((page) => page.AppShell),
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/pages/home').then((page) => page.HomePage),
          meta: { i18n: 'nav.dashboard' },
        },
        {
          // «Счета» became «Капитал» (owner, 27.11; Q37): the old page and its named links open Capital, the account
          // pages below keep their `/stores/:id…` paths.
          path: 'stores',
          name: 'stores',
          redirect: (to) => ({ name: 'money-wealth', query: to.query, hash: to.hash }),
        },
        {
          path: 'stores/:id',
          name: 'wallet',
          component: () => import('@/pages/wallet').then((page) => page.WalletPage),
          meta: { i18n: 'nav.wallets' },
        },
        {
          // An account's balance by day (board 442549): its sum box leads here.
          path: 'stores/:id/history',
          name: 'wallet-history',
          component: () => import('@/pages/wallet').then((page) => page.AccountHistoryPage),
          meta: { i18n: 'accountScreen.history.title' },
        },
        {
          // An account's statement (board 442759): «Выписка» of the balance history.
          path: 'stores/:id/statement',
          name: 'wallet-statement',
          component: () => import('@/pages/wallet').then((page) => page.AccountStatementPage),
          meta: { i18n: 'accountScreen.statement.title' },
        },
        {
          path: 'stores/:id/settings',
          name: 'wallet-settings',
          component: () => import('@/pages/wallet-settings').then((page) => page.WalletSettingsPage),
          meta: { i18n: 'walletSettings.nav' },
        },
        {
          path: 'transactions',
          component: () => import('@/pages/transactions').then((page) => page.TransactionsSection),
          children: [
            {
              path: '',
              name: 'transactions',
              component: () => import('@/pages/transactions').then((page) => page.Transactions),
              meta: { i18n: 'nav.transactions' },
            },
            {
              // Contacts left the Transactions section; old links keep their query.
              path: 'contacts',
              redirect: (to) => ({ name: 'contacts', query: to.query, hash: to.hash }),
            },
            {
              // What the crypto module read from its sources; the filter is in the query (spec E10).
              path: 'crypto',
              name: 'crypto-operations',
              component: () => import('@/pages/crypto-operations').then((page) => page.CryptoOperations),
              meta: { i18n: 'cryptoTrack.operations.title' },
            },
            {
              path: 'calendar',
              name: 'transactions-calendar',
              component: () => import('@/pages/transactions').then((page) => page.TransactionsCalendar),
              meta: { i18n: 'nav.transactions' },
            },
            {
              // One day of spending (board 409200) is the calendar's day panel now (owner, 27.11): the old address opens it.
              path: 'day/:date(\\d{4}-\\d{2}-\\d{2})',
              name: 'transactions-day',
              redirect: (to) => ({
                name: 'transactions-calendar',
                query: { ...to.query, day: String(to.params.date) },
              }),
            },
            {
              path: 'bonuses',
              name: 'transactions-bonuses',
              component: () => import('@/pages/transactions').then((page) => page.TransactionsBonuses),
              meta: { i18n: 'nav.transactions' },
            },
          ],
        },
        {
          // «Люди» (board 847604): debts both ways, the people and the open events.
          path: 'contacts',
          name: 'contacts',
          component: () => import('@/pages/people').then((page) => page.PeopleHome),
          meta: { i18n: 'nav.section.people' },
        },
        {
          // The whole contact list (boards 848766, 850008), «Контакты ›» of «Балансы».
          path: 'contacts/list',
          name: 'contacts-list',
          component: () => import('@/pages/people').then((page) => page.ContactsList),
          meta: { i18n: 'peopleScreen.contactsTitle' },
        },
        { path: 'contacts/all', redirect: (to) => ({ name: 'contacts-list', query: to.query }) },
        {
          // «Долги» (board 858694): the debts month by month and who has owed longest.
          path: 'contacts/debts',
          name: 'people-debts',
          component: () => import('@/pages/people').then((page) => page.PeopleDebts),
          meta: { i18n: 'peopleScreen.debtsTitle' },
        },
        {
          // «История реквизитов» of a company (board 861206 / 1016299): its dated versions.
          path: 'contacts/:id/requisites',
          name: 'people-contact-requisites',
          component: () => import('@/pages/people').then((page) => page.RequisitesHistory),
          meta: { i18n: 'requisitesHistory.title' },
        },
        {
          // A person (board 858478): titled by the name in the shell.
          path: 'contacts/:id',
          name: 'people-contact',
          component: () => import('@/pages/people').then((page) => page.ContactPage),
          meta: { i18n: 'nav.section.people' },
        },
        moneyRoutes,
        cryptoRoutes,
        ...automationsRoutes,
        ...settingsRoutes,
        ...toolsRoutes,
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

/** The window title: the screen's name in the UI language, then the app's. */
function setTitle(route: RouteLocationNormalized) {
  const app = i18n.global.t('app.title')
  const key = route.meta.i18n as string | undefined
  document.title = key ? `${i18n.global.t(key)} · ${app}` : app
}

// Old links open the settings window with `?settings=` over any page; it is a page now (mockup page 12).
router.beforeEach((to) => settingsTarget(to.query) ?? true)
// The crypto module's screens only while it is on (owner, Q17).
guardCryptoModule(router)

router.afterEach(setTitle)
watch(i18n.global.locale, () => setTitle(router.currentRoute.value))
