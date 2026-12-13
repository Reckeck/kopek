// Owner 11.12: «при удалении [архивного имущества] отображать какие ссылки остались». An archived home with a rent item,
// two tied operations and a mortgage lists exactly these (the rent apart, as going with it); a tap opens each; once
// the operations and the mortgage are gone the delete passes.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

interface Setup {
  home: string
  loan: string
  rent: string
  tied: string[]
}

async function prepare(app: App, tag: number | string): Promise<Setup> {
  return app.page.eval<Setup>(`${CALL}
    const input = (name, kind, extra = {}) => ({ name, kind, color: '', note: '', parent_id: null, sub_type: null, binding: null,
      purpose: kind === 'bank' ? 'everyday' : null, liability: null, contact_id: null, custody: null, property: null, secured_by: null,
      provider: null, margin: null, opening: null, card: null, ...extra })
    const { txId } = await import('/src/shared/lib/transactions/index.ts')
    const stores = await call('list_stores')
    const home = await call('create_store', { input: input('PDL Дом ${tag}', 'property', { property: { category: 'flat', address: '', area: null,
      purchased_at: null, purchase_price: null, currency: 'usd', rented: true } }) })
    const loan = await call('create_store', { input: input('PDL Ипотека ${tag}', 'liability', { secured_by: home.id,
      liability: { kind: 'mortgage', rate: '12', limit: null, due_day: 10, monthly_payment: '1000' } }) })
    const rent = await call('create_utility_item', { input: { name: 'PDL аренда ${tag}', active: true,
      kind: { housing: { amount: '500', due_day: 5, deposit: null, deposit_settled: false } },
      currency: 'rub', property_id: home.id, store_id: null, category: 'utilities' } })
    const bank = stores.find((row) => row.kind === 'bank' && !row.archived && !row.parent_id)
    const tied = []
    for (const comment of ['PDL один', 'PDL два']) {
      const common = { timestamp: new Date().toISOString(), comment, categories: ['utilities'], flow_id: null, contact_id: null,
        price_usd: null, fx_override: null, price: null, price_currency: null, property_id: home.id }
      const saved = await call('add_transaction', { input: { type: 'payment', common, store_id: bank.id, asset: ${RUB},
        amount: comment === 'PDL один' ? '20' : '35', fee: null, to: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
      tied.push(txId(saved))
    }
    await call('archive_store', { id: home.id, archived: true })
    ${REFRESH}
    return { home: home.id, loan: loan.id, rent: rent.id, tied }`)
}

async function openDelete(app: App, id: string, width: 390 | 1280) {
  await app.at(`/stores/${id}`, { width })
  await app.waitFor(`return document.querySelector('[data-account-delete]') !== null`, 'the delete row')
  await app.page.eval(
    `document.querySelector('[data-account-delete]').scrollIntoView({ block: 'center' }); return true`,
  )
  await app.click('[data-account-delete]')
}

const groups = (app: App) =>
  app.page.eval<Record<string, number>>(
    `return Object.fromEntries([...document.querySelectorAll('[data-store-links] [data-links-kind]')].map((group) => [group.dataset.linksKind, group.querySelectorAll('[data-store-link]').length]))`,
  )

for (const width of [1280, 390] as const) {
  test(`an archived home lists what holds it, a tap opens each, then the delete passes (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const setup = await prepare(app, width)

    await openDelete(app, setup.home, width)
    await app.waitFor(`return document.querySelector('[data-store-links]') !== null`, 'the list')
    await app.waitFor(
      `return !document.querySelector('[data-links-kind="operation"]')?.textContent.includes('Операция')`,
      'the operation titles',
    )
    // The rent is the home's own: it goes with it and never holds it (owner 13.12).
    expect(await groups(app)).toEqual({ account: 1, operation: 2 })
    expect(await app.text('[data-store-links]')).toContain(`PDL Ипотека ${width}`)
    expect(await app.text('[data-store-links-going]')).toContain(`PDL аренда ${width}`)
    // Already archived: no second «В архив»; the notice says the valuations go with it.
    expect(await app.exists('[data-links-archive]')).toBe(false)
    expect(await app.exists('[data-confirm-action]')).toBe(false)
    expect(await app.exists('[data-store-links-own]')).toBe(true)
    await app.screenshot(`pdl-links-${width}`)

    // A tap closes the dialog and opens the record: the mortgage's page.
    await app.clickText('[data-store-link]', `PDL Ипотека ${width}`)
    await app.waitFor(`return location.pathname === '/stores/${setup.loan}'`, 'the mortgage page')
    expect(await app.exists('[data-store-links]')).toBe(false)

    await openDelete(app, setup.home, width)
    await app.waitFor(`return document.querySelector('[data-store-links]') !== null`, 'the list again')
    await app.click('[data-links-kind="operation"] [data-store-link]')
    await app.waitFor(`return location.search.includes('open=tx')`, 'the operation card')

    await app.page.eval(`${CALL}
      await call('delete_transactions', { ids: ${JSON.stringify(setup.tied)} })
      await call('delete_utility_item', { id: ${JSON.stringify(setup.rent)} })
      await call('delete_store', { id: ${JSON.stringify(setup.loan)} })
      ${REFRESH}
      return true`)
    await openDelete(app, setup.home, width)
    await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the plain question')
    expect(await app.exists('[data-store-links]')).toBe(false)
    await app.screenshot(`pdl-clear-${width}`)
    await app.click('[data-confirm-action]')
    await app.waitFor(`return location.pathname !== '/stores/${setup.home}'`, 'left the deleted account')
    expect(
      await app.page.eval<boolean>(
        `${CALL} return (await call('list_stores')).some((row) => row.id === ${JSON.stringify(setup.home)})`,
      ),
    ).toBe(false)
  })
}

const GLOBALS = 'globalThis'

for (const width of [1280, 390] as const) {
  test(`the delete dialog claims nothing while the list loads and says so when it fails (${width})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    const setup = await prepare(app, `s${width}`)
    await app.page.eval(`${GLOBALS}.__mockLatency = 4000; return true`)
    await openDelete(app, setup.home, width)
    await app.waitFor(`return document.querySelector('[data-slot="skeleton"]') !== null`, 'the skeleton')
    expect(await app.exists('[data-confirm-action]')).toBe(false)
    expect(await app.exists('[data-links-archive]')).toBe(false)
    expect(await app.text('[role="dialog"]')).not.toContain('Ничто больше')
    await app.page.eval('await new Promise((done) => setTimeout(done, 600)); return true')
    await app.screenshot(`pdl-loading-${width}`)
    await app.page.eval(`${GLOBALS}.__mockLatency = 0; return true`)
    await app.waitFor(`return document.querySelector('[data-store-links]') !== null`, 'the list after loading')

    await app.press('Escape')
    await app.page.eval(`${GLOBALS}.__mockStoreLinksFail = true; return true`)
    await openDelete(app, setup.home, width)
    await app.waitFor(`return document.querySelector('[role="dialog"] [role="alert"]') !== null`, 'the error')
    expect(await app.exists('[data-confirm-action]')).toBe(false)
    await app.screenshot(`pdl-error-${width}`)
    await app.page.eval(`${GLOBALS}.__mockStoreLinksFail = false; return true`)
    await app.clickText('[role="dialog"] button', 'Повторить')
    await app.waitFor(`return document.querySelector('[data-store-links]') !== null`, 'the list after a retry')
  })
}

test('a link that appears while the question is open turns it into the list', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const setup = await prepare(app, 'late')
  await app.page.eval(`${CALL}
    await call('delete_transactions', { ids: ${JSON.stringify(setup.tied)} })
    await call('delete_utility_item', { id: ${JSON.stringify(setup.rent)} })
    await call('delete_store', { id: ${JSON.stringify(setup.loan)} })
    ${REFRESH}
    return true`)
  await openDelete(app, setup.home, 1280)
  await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the plain question')
  await app.page.eval(`${CALL}
    const { txId } = await import('/src/shared/lib/transactions/index.ts')
    const bank = (await call('list_stores')).find((row) => row.kind === 'bank' && !row.archived && !row.parent_id)
    const common = { timestamp: new Date().toISOString(), comment: 'PDL late', categories: ['utilities'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, property_id: ${JSON.stringify(setup.home)} }
    await call('add_transaction', { input: { type: 'payment', common, store_id: bank.id, asset: ${RUB}, amount: '5', fee: null, to: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    return true`)
  await app.click('[data-confirm-action]')
  await app.waitFor(
    `return document.querySelector('[data-links-kind="operation"]') !== null`,
    'the list after a refusal',
  )
  expect(await app.exists('[data-confirm-action]')).toBe(false)
})

test('a rent item of an archived home opens itself from the list', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const setup = await prepare(app, 'rent')
  await openDelete(app, setup.home, 1280)
  await app.waitFor(
    `return document.querySelector('[data-store-links-going] [data-store-link]') !== null`,
    'the rent row',
  )
  await app.click('[data-store-links-going] [data-store-link]')
  await app.waitFor(`return location.search.includes('item=${setup.rent}')`, 'the item in the address')
  await app.waitFor(`return document.querySelector('[role="dialog"]') !== null`, 'the item sheet')
})
