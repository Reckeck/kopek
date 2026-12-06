import { watch } from 'vue'
import { type RouteLocationNormalized, createRouter, createWebHistory } from 'vue-router'

import { i18n } from '@/shared/config/i18n'
import { settingsTarget } from '@/shared/lib/settings-link'

import { areaOffRoute, guardAreas } from './areas.routes'
import { automationsRoutes } from './automations.routes'
import { cryptoRoutes, guardCryptoModule } from './crypto.routes'
import { moneyRoutes } from './money.routes'
import { installPageTransition } from './page-transition'
import { settingsRoutes } from './settings.routes'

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
          // «Капитал» (boards 441287, 441799): the top of the Capital section. It left `/money/wealth` (Q33, no redirect);
          // the route name every link and tour uses stays.
          path: 'capital',
          name: 'money-wealth',
          component: () => import('@/pages/stores').then((page) => page.CapitalPage),
          meta: { i18n: 'nav.section.capital', group: 'wealth' },
        },
        {
          // An account (board 386151): its balance history, its statement and its settings sheet are its `?view=` (Q49:
          // no `/stores/:id/history|statement|settings`).
          path: 'stores/:id',
          name: 'wallet',
          component: () => import('@/pages/wallet').then((page) => page.WalletPage),
          meta: { i18n: 'nav.wallets' },
        },
        {
          // «Операции» (boards 438602, 375046): the list, the calendar, the bonuses and the crypto module's operations are
          // its `?view=` (Q33/Q49: no `/transactions/calendar|bonuses|crypto`).
          path: 'transactions',
          name: 'transactions',
          component: () => import('@/pages/transactions').then((page) => page.TransactionsSection),
          meta: { i18n: 'nav.transactions' },
        },
        {
          // «Люди» (board 847604): debts both ways, the people, the open events and the debts; the whole contact list is its
          // `?view=contacts` (Q33: no `/contacts/list`, `/contacts/debts`).
          path: 'contacts',
          name: 'contacts',
          component: () => import('@/pages/people').then((page) => page.PeoplePage),
          meta: { i18n: 'nav.section.people' },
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
        {
          // «Запланировано и в пути» (spec redesign-b v3.4, ADR 06): planned and in-transit money; the profile menu leads here.
          path: 'planned',
          name: 'planned',
          component: () => import('@/pages/planned').then((page) => page.PlannedPage),
          meta: { i18n: 'planned.title' },
        },
        {
          // «Документы» (spec redesign-b v3.6, ADR 08): invoices, acts and contracts.
          path: 'documents',
          name: 'documents',
          component: () => import('@/pages/documents').then((page) => page.DocumentsPage),
          meta: { i18n: 'documents.title' },
        },
        {
          // «Шаблоны»: the user's own templates, copies of the country packs' ones (T146).
          path: 'documents/templates',
          name: 'document-templates',
          component: () => import('@/pages/documents').then((page) => page.TemplatesPage),
          meta: { i18n: 'templates.title' },
        },
        {
          // A template's editor: phone list + sheet, desktop three panes (T146/T147).
          path: 'documents/templates/:id',
          name: 'document-template',
          component: () => import('@/pages/documents').then((page) => page.TemplateEditorPage),
          meta: { i18n: 'templates.title' },
        },
        {
          // One document: a draft's editor, an issued one's sheet, share and scan (T145).
          path: 'documents/:id',
          name: 'document',
          component: () => import('@/pages/documents').then((page) => page.DocumentPage),
          meta: { i18n: 'documents.title' },
        },
        moneyRoutes,
        cryptoRoutes,
        areaOffRoute,
        ...automationsRoutes,
        ...settingsRoutes,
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
// The advanced level's screens and the modules «Бизнес», «Имущество» likewise (spec app-levels D6).
guardAreas(router)

// After the guards above: only a navigation that will commit takes the old page's picture.
installPageTransition(router)

router.afterEach(setTitle)
watch(i18n.global.locale, () => setTitle(router.currentRoute.value))

/**
 * A screen's code that failed to load (the app was rebuilt while open, or a dev server reload hit a half-saved file)
 * would leave the old screen under the new title (owner, 29.11: «сломалось переключение страниц»): open the target
 * afresh instead. Once per target, so a screen that is really broken shows its error rather than reloading forever.
 */
const CHUNK_FAILED = /dynamically imported module|Importing a module script failed|error loading dynamically imported/i
router.onError((error: unknown, to) => {
  if (!CHUNK_FAILED.test(String((error as Error)?.message ?? error))) return
  const key = `chunk-retry:${to.fullPath}`
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch {
    return
  }
  window.location.assign(to.fullPath)
})
router.afterEach((to) => {
  try {
    sessionStorage.removeItem(`chunk-retry:${to.fullPath}`)
  } catch {}
})
