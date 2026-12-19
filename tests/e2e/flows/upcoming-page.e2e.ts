// «Скоро» (soon-notices, owner 19.12): one feed by day — money in transit on top, then the recurring payments and the
// expected money interleaved by day, the «придёт / уйдёт» totals, «Запланировать» / «Ожидаю деньги», the utilities as
// a part of the page, the finished ones folded into «Прошло». It took the place of «Счета и напоминания» and
// «Запланировано»; at the simple level the expected money is not shown (that level cannot create it).
import { expect, test, type App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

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

const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`
const widths = `return [document.scrollingElement.scrollWidth, document.scrollingElement.clientWidth].join('/')`

test('the feed: in transit, by day; «Пришло» links the booked operation, «Сдвинуть», «Отменить» folds into «Прошло»', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const ids = await seed(app, 'T109')
  await app.at('/money/upcoming', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-planned-section="transit"] [data-planned-row="${ids.transit}"]') !== null`,
    'the item in transit',
  )
  expect(await app.exists(`[data-upcoming-day] [data-planned-row="${ids.sale}"]`)).toBe(true)
  expect(await app.exists('[data-upcoming-day] [data-upcoming-item]')).toBe(true)
  expect(await app.text('[data-upcoming-coming]')).toMatch(/\d/)
  expect(await app.exists('[data-planned-new="transfer"]')).toBe(true)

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
  await app.click('[data-upcoming-done]')
  await app.waitFor(
    `return document.querySelector('[data-planned-section="done"] [data-planned-row="${ids.plan}"]') !== null`,
    'among the done',
  )
})

for (const width of [360, 390, 1280] as const) {
  test(`${width}: the page fits, the utilities are a part of it, Home's «Ближайшие 7 дней» leads here`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await seed(app, `W${width}`)
    await app.at('/money/upcoming', { width })
    await app.waitFor(`return document.querySelector('[data-upcoming-day]') !== null`, 'the feed')
    await app.waitFor(`return document.querySelector('[data-bills-utilities]') !== null`, 'the utilities')
    console.info(`upcoming ${width}: scrollWidth/clientWidth ${await app.page.eval<string>(widths)}`)
    expect(await app.page.eval<boolean>(fits)).toBe(true)
    await app.screenshot(`soon-${width}`)
  })
}

test('Home «Ближайшие 7 дней» opens «Скоро»; the old addresses are gone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('a[href="/money/upcoming"]') !== null`, 'the link to «Скоро»')
  await app.click('a[href="/money/upcoming"]')
  await app.waitFor(`return location.pathname === '/money/upcoming'`, 'the page')
  await app.waitFor(`return document.querySelector('[data-upcoming-page]') !== null`, 'the page content')
  const names = await app.page.eval<string>(
    `const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
     return ['/planned', '/money/bills'].map((path) => String(router.resolve(path).matched.at(-1)?.name ?? '')).join('|')`,
  )
  expect(names).not.toMatch(/planned|money-bills/)
})

test('the simple level shows no expected money and no «Запланировать»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const ids = await seed(app, 'S1')
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault({ ui_level: 'simple' })
    return true`)
  await app.at('/money/upcoming', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-upcoming-totals]') !== null`, 'the page')
  expect(await app.exists(`[data-planned-row="${ids.transit}"]`)).toBe(false)
  expect(await app.exists('[data-planned-new]')).toBe(false)
  expect(await app.page.eval<boolean>(fits)).toBe(true)
})
