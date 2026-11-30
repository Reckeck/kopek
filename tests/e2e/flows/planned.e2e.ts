// T109 (spec redesign-b v3.4, ADR 06; boards «Planned and in transit»): the list groups what is in transit and what is
// planned; «Пришло» offers the operation already booked within ±2 % and links it, «Сдвинуть» moves a week, «Отменить»
// cancels; on a phone the top bar says «Запланировано» and the profile menu leads there.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A card, a deposit; 250 000 in transit from the deposit, an awaited income of 18 000 already booked as 17 800, a plan. */
async function seed(app: App, tag: string): Promise<Record<string, string>> {
  return JSON.parse(
    await app.page.eval<string>(`${CALL}
      const day = (shift) => { const at = new Date(); at.setDate(at.getDate() + shift); return at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0') }
      const bank = (name, amount) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount } } })
      const card = await bank('${tag} card', '1000')
      const deposit = await bank('${tag} deposit', '300000')
      const expect = (input) => call('create_expected', { input: { asset: ${RUB}, earliest: day(0), latest: day(5), note: '', ...input } })
      const transit = await expect({ kind: 'transfer', from: { store: deposit.id }, to_store_id: card.id, amount: '250000', state: 'in_transit', note: '${tag} со вклада' })
      const sale = await expect({ kind: 'income', to_store_id: card.id, amount: '18000', note: '${tag} Авито' })
      const plan = await expect({ kind: 'income', to_store_id: card.id, amount: '5620', note: '${tag} долг' })
      const common = { timestamp: new Date().toISOString(), comment: '${tag} пришло с Авито', categories: ['income_other'], flow_id: null, contact_id: null,
        price_usd: null, fx_override: null, price: null, price_currency: null }
      const booked = await call('add_transaction', { input: { type: 'topup', common, store_id: card.id, asset: ${RUB}, amount: '17800', fee: null, from: null,
        details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return JSON.stringify({ card: card.id, transit: transit.id, sale: sale.id, plan: plan.id, booked: booked.topup.meta.id })`),
  )
}

const itemOf = (app: App, id: string) =>
  app.page
    .eval<string>(`${CALL} return JSON.stringify((await call('list_expected')).find((item) => item.id === '${id}'))`)
    .then(JSON.parse)

test('the list: in transit, planned; «Пришло» links the booked operation, «Сдвинуть», «Отменить»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const ids = await seed(app, 'T109')
  await app.at('/planned', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-planned-section="transit"] [data-planned-row="${ids.transit}"]') !== null`,
    'the item in transit',
  )
  expect(await app.exists(`[data-planned-section="planned"] [data-planned-row="${ids.sale}"]`)).toBe(true)
  expect(await app.text('[data-planned-totals]')).toMatch(/250\s000/)

  await app.page.eval(`document.querySelector('[data-planned-filter="transit"]').click(); return true`)
  await app.waitFor(`return document.querySelector('[data-planned-row="${ids.sale}"]') === null`, 'only the transit')
  await app.page.eval(`document.querySelector('[data-planned-filter="all"]').click(); return true`)
  await app.waitFor(`return document.querySelector('[data-planned-row="${ids.sale}"]') !== null`, 'all again')

  // «Пришло» on the sale: the booked 17 800 is within 2 % of 18 000 — linked, nothing booked twice.
  await app.click(`[data-planned-row="${ids.sale}"] [data-planned-arrived]`)
  await app.click(`[data-expected-match="${ids.booked}"]`)
  await app.waitFor(`return document.querySelector('[data-expected-arrived]') === null`, 'the dialog closed')
  expect(await itemOf(app, ids.sale)).toMatchObject({ state: 'arrived', settled_tx_id: ids.booked })

  const before = await itemOf(app, ids.plan)
  await app.click(`[data-planned-row="${ids.plan}"] [data-planned-shift]`)
  await app.waitFor(
    `${CALL} return (await call('list_expected')).find((item) => item.id === '${ids.plan}').latest !== '${before.latest}'`,
    'moved',
  )
  await app.click(`[data-planned-row="${ids.plan}"] [data-planned-cancel]`)
  await app.waitFor(
    `${CALL} return (await call('list_expected')).find((item) => item.id === '${ids.plan}').state === 'cancelled'`,
    'cancelled',
  )
  await app.waitFor(
    `return document.querySelector('[data-planned-section="done"] [data-planned-row="${ids.plan}"]') !== null`,
    'among the done',
  )
  await app.screenshot('t109-planned-1280')
})

test('a phone reaches «Запланировано» from the profile menu, the top bar says it short', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await app.page.eval(`document.querySelector('[data-profile-trigger]').click(); return true`)
  await app.clickText('button, a, [role="menuitem"]', '^Запланировано')
  await app.waitFor(`return location.pathname === '/planned'`, 'the planned page')
  await app.waitFor(
    `return /^Запланировано$/.test(document.querySelector('header h1, [data-page-title]')?.textContent.trim() ?? '')`,
    'the short title',
  )
  await app.screenshot('t109-planned-390')
})
