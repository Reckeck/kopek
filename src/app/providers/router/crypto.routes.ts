import type { RouteRecordRaw } from 'vue-router'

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
