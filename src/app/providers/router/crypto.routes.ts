import type { RouteRecordRaw, Router } from 'vue-router'

import { CRYPTO_MODULE_OFF_ROUTE, isCryptoModuleLocation, resolveCryptoModule } from '@/shared/lib/crypto-module'

import { queryClient } from '../query'

/**
 * The crypto module's own screens (stage 3). The operations list lives under
 * «Transactions» (spec E10), because it is the same kind of thing as a
 * transaction; a DeFi position is not, so it has a section of its own.
 */
export const cryptoRoutes: RouteRecordRaw = {
  path: 'crypto',
  children: [
    {
      // «Крипто» (boards 441535, 1020684): «Капитал › Счета › Крипто».
      path: '',
      name: 'capital-crypto',
      component: () => import('@/pages/stores').then((page) => page.CryptoPage),
      meta: { i18n: 'accountsScreen.group.crypto' },
    },
    {
      // The module is hidden (below level 3 or switched off): what it is and how to turn it on (owner, Q17).
      path: 'module',
      name: 'crypto-module',
      component: () => import('@/pages/crypto-module').then((page) => page.CryptoModulePage),
      meta: { i18n: 'cryptoModule.settingsRow' },
    },
    {
      // What the followed addresses hold inside protocols (spec D0; the list itself is D6).
      path: 'positions',
      name: 'crypto-positions',
      component: () => import('@/pages/crypto-positions').then((page) => page.CryptoPositionsPage),
      meta: { i18n: 'cryptoTrack.positions.title' },
    },
    {
      // One coin across every account (boards 383072 phone, 1017793 desktop): `:id` is its asset key, as `asset:<key>`.
      path: 'asset/:id',
      name: 'capital-asset',
      component: () => import('@/pages/capital-asset').then((page) => page.AssetPage),
      meta: { i18n: 'assetScreen.title' },
    },
    {
      // One DeFi position (pool 383915 / 1018485, lending and staking 384058 / 1018650).
      path: 'positions/:id',
      name: 'capital-position',
      component: () => import('@/pages/capital-position').then((page) => page.PositionPage),
      meta: { i18n: 'positionScreen.title' },
    },
  ],
}

/**
 * A crypto screen (or the module's view of another page, `/money/operations?view=crypto`) opens only while the module is
 * on (level 3 and not switched off); otherwise its explain screen, with
 * where the user was going in `?from=`. A locked vault answers nothing here: the unlock guard decides.
 */
export function guardCryptoModule(router: Router) {
  router.beforeEach(async (to) => {
    if (!isCryptoModuleLocation(to.name, to.query)) return true
    const on = await resolveCryptoModule(queryClient)
    return on === false ? { name: CRYPTO_MODULE_OFF_ROUTE, query: { from: to.fullPath } } : true
  })
}
