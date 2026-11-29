import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
/** The quick-add module the app runs: after a hot update its URL carries a `?t=`, and a plain import would get a twin. */
const QUICK = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const quick = await import(urlOf('shared/lib/quick-add.ts'));`
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A bank with one card; `opening` puts money on the bank itself (its «Основной»), else the parent holds nothing. */
async function bankWithCard(app: App, name: string, opening: boolean): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const base = { kind: 'bank', color: '#0ea5e9', note: '' }
    const bank = await call('create_store', { input: { ...base, name: '${name}', ${opening ? `opening: { asset: ${RUB}, amount: '500' }` : ''} } })
    await call('create_store', { input: { ...base, name: 'Card', parent_id: bank.id, sub_type: 'card', binding: { asset: ${RUB} } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return bank.id`)
}

const groupOnly = (app: App, id: string) =>
  app.page.eval<boolean>(
    `${CALL} return (await call('list_stores')).find((store) => store.id === '${id}')?.group_only === true`,
  )

// The page is shared by the tests of a run: a quick form left open would sit over the next screen.
afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`${QUICK} quick.quickAddOpen.value = false; return true`)
  } finally {
    await app.close()
  }
})

// Owner Q61: «Выключить основной счёт» — a parent with nothing of its own becomes a group of its sub-accounts.
test('a zero «Основной» switches off from its «⋯»: the line goes and the quick form does not offer the parent', async ({
  app,
}) => {
  await app.unlock()
  const id = await bankWithCard(app, 'Q61 group', false)
  await app.at(`/stores/${id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-sub-own]') !== null`, 'the «Основной» line')
  await app.click('[data-sub-own] button[aria-label]')
  await app.clickText('[data-action-sheet] button', '^Turn off the main balance')
  await app.waitFor(`return document.querySelector('[data-sub-only]') !== null`, '«Только субсчета»')
  expect(await app.exists('[data-sub-own]')).toBe(false)
  expect(await app.exists('[data-account-reconcile]')).toBe(false)
  expect(await groupOnly(app, id)).toBe(true)

  // Asked to start on it, the quick form does not: the parent is a heading of its card in the picker, never picked.
  await app.page.eval(`${QUICK} quick.openQuickAdd({ kind: 'payment', storeId: '${id}' }); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-add"] #quick-store') !== null`,
    'the quick form',
  )
  await app.click('[data-overlay="quick-add"] #quick-store')
  await app.waitFor(`return document.querySelector('[data-store-tree]') !== null`, 'the wallet picker')
  const parentRow = `[...document.querySelectorAll('[data-store-tree] [data-tree-row]')].find((row) => row.textContent.includes('Q61 group'))`
  await app.waitFor(`return Boolean(${parentRow})`, 'the parent in the picker')
  expect(await app.page.eval<string | null>(`return ${parentRow}.getAttribute('aria-pressed')`)).toBeNull()

  // Turned back on from the settings on the account's page (Q68), «Основной» is there again.
  await app.page.eval(`${QUICK} quick.quickAddOpen.value = false; return true`)
  await app.waitFor(`return document.querySelector('[data-overlay="quick-add"]') === null`, 'the quick form closed')
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('#account-own-balance') !== null`, 'the own balance switch')
  expect(
    await app.page.eval<string | null>(
      `return document.querySelector('#account-own-balance').getAttribute('aria-checked')`,
    ),
  ).toBe('false')
  await app.click('#account-own-balance')
  await app.waitFor(
    `${CALL} return (await call('list_stores')).find((store) => store.id === '${id}')?.group_only === false`,
    'on again',
  )
})

test('with money on «Основной» the switch is refused with the hint, and «Перевести» starts a transfer from it', async ({
  app,
}) => {
  await app.unlock()
  const id = await bankWithCard(app, 'Q61 own', true)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('#account-own-balance') !== null`, 'the own balance switch')
  await app.click('#account-own-balance')
  await app.waitFor(`return document.querySelector('[data-overlay="own-balance-hint"]') !== null`, 'the hint')
  expect(await groupOnly(app, id)).toBe(false)
  // The core says the same when asked directly.
  const code = await app.page.eval<string>(`${CALL}
    try { await call('set_store_group_only', { id: '${id}', groupOnly: true }); return 'ok' } catch (err) { return err.code }`)
  expect(code).toBe('OWN_BALANCE_NOT_EMPTY')

  await app.click('[data-own-balance-move]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-add"] #quick-store') !== null`,
    'the quick form',
  )
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-add"] #quick-store')?.textContent.includes('Q61 own')`,
    'the transfer from the parent',
  )
})
