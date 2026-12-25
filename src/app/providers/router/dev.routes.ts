import type { RouteRecordRaw } from 'vue-router'

/**
 * Developer tools: the router takes these only when `__DEV_TOOLS__` is on (`define` in vite.config.ts), so a production
 * build has neither the routes nor the page chunks.
 */
export const devRoutes: RouteRecordRaw[] = [
  {
    // The vault browser (spec kopek.vault-browser): what the open vault holds, read-only. Its place is `?c=&i=`.
    path: 'dev/vault',
    name: 'vault-browser',
    component: () => import('@/pages/vault-browser').then((page) => page.VaultBrowserPage),
    meta: { i18n: 'vaultBrowser.title' },
  },
]
