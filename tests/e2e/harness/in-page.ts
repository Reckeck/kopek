/**
 * Code a test runs in the page (`app.page.eval`) to reach the app's own modules. Never through
 * `performance.getEntriesByType('resource')`: that buffer holds 250 entries, so in a full run (as in CI) the module
 * looked for is not there. And not through a bare `/src/…` import either: after a hot update (a file changed while the
 * run goes on) the app runs the module from `…?t=…`, and the bare URL is a stale copy with stale state.
 */

/**
 * Installed in every new document (`connect`): an observer that keeps the URL of every module the page loads, in
 * order, with no cap — `urlOf` takes the newest one.
 */
export const MODULE_LOG = `(() => {
  if (window.__e2eModules) return
  const urls = []
  window.__e2eModules = urls
  try {
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) urls.push(entry.name) })
      .observe({ type: 'resource', buffered: true })
  } catch {}
})()`

/** `urlOf('shared/lib/quick-add.ts')`: the URL of the `src/` module the app runs now. */
export const URL_OF = `const urlOf = (name) =>
  [...(window.__e2eModules ?? [])].reverse().find((url) => url.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;`

/** `mockTransactions`: every operation as the app reads it, through its IPC (`list_transactions`, no filter). */
export const TRANSACTIONS = `${URL_OF}
  const { call: callIpc } = await import(urlOf('shared/api/ipc.ts'));
  const { emptyTxFilter } = await import(urlOf('shared/lib/tx-filter.ts'));
  const mockTransactions = await callIpc('list_transactions', { filter: emptyTxFilter() });`
