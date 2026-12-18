import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const USD = `{ symbol: 'USD', name: 'USD', coingecko_id: null, chain: 'fiat', contract: null, quote: 'USD' }`
/** Far above any month of the demo, so «Куда идёт доход» shows whether the income counts in a month. */
const INCOME = 9_000_000

const pad = (value: number) => String(value).padStart(2, '0')
function monthBack(back: number): string {
  const now = new Date()
  const stamp = new Date(now.getFullYear(), now.getMonth() - back, 1)
  return `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}`
}
const lastDay = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return `${month}-${pad(new Date(year, number, 0).getDate())}`
}

const INCOME_FIGURE = `document.querySelector('[data-review-figure="income"] dd')`
const SETTLED = `const { queryClient } = await import('/src/app/providers/query/index.ts')
  return queryClient.isFetching() === 0 && /\\d/.test(${INCOME_FIGURE}?.textContent ?? '')`

/** The income of the month on «Итоги» (R2, «Доходы»), in whole units, once every query has landed. */
async function whereIncome(app: App, month: string): Promise<number> {
  await app.page.eval(
    `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.replace('/money/review?month=${month}'); return true`,
  )
  await app.waitFor(`if (!location.search.includes('${month}')) return false; ${SETTLED}`, `the income of ${month}`)
  return Number(await app.page.eval<string>(`return (${INCOME_FIGURE}?.textContent ?? '').replace(/[^\\d]/g, '')`))
}

const BASIS = `document.querySelector('[data-basis-switch]')?.dataset.basis`

/** The reading is a chip that opens the two choices (budget rework W3c): pick one and wait for the page to follow. */
async function flip(app: App, basis: 'period' | 'money_date') {
  if ((await app.page.eval<string>(`return location.pathname`)) !== '/money') {
    await app.page.eval(
      `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.replace('/money'); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-basis-chip]') !== null`, 'the reading chip')
  }
  await app.click('[data-basis-chip]')
  await app.waitFor(
    `return document.querySelectorAll('[data-overlay="option-picker"] section button').length === 2`,
    'the two readings',
  )
  await app.page.eval(
    `document.querySelectorAll('[data-overlay="option-picker"] section button')[${basis === 'period' ? 0 : 1}].click(); return true`,
  )
  await app.waitFor(`return ${BASIS} === '${basis}'`, `the reading on ${basis}`)
}

/** Both readings agree: the page has neither the reading chip nor the note under the month. */
const ONE_READING = `document.querySelector('[data-basis-switch]') === null && document.querySelector('[data-basis-note]') === null`

/** The month's page once every query has landed, then whether it shows only one reading (nothing to switch). */
async function oneReading(app: App, month: string): Promise<boolean> {
  await app.page.eval(
    `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.replace('/money?month=${month}'); return true`,
  )
  await app.waitFor(
    `const { queryClient } = await import('/src/app/providers/query/index.ts')
     return location.search.includes('${month}') && document.querySelector('[data-month-block="hero"], [data-month-empty]') !== null && queryClient.isFetching() === 0`,
    `the readings of ${month}`,
  )
  return app.page.eval<boolean>(`return ${ONE_READING}`)
}

// B12: a salary for one month paid in the next counts in the month it is for «По периоду» and in the month it was paid
// «По дате денег»; the switch on the Budget page moves it.
test('an income paid in one month for the month before moves between months when the reading switches', async ({
  app,
}) => {
  await app.unlock()
  const paid = monthBack(1)
  const forMonth = monthBack(2)
  await app.page.eval(`${CALL}
    const bank = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'Basis bank', opening: { asset: ${USD}, amount: '1' } } })
    const common = { timestamp: '${paid}-10T09:00:00Z', comment: 'Basis salary', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null,
      period: { kind: 'month', start: '${forMonth}-01', end: '${lastDay(forMonth)}' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: bank.id, asset: ${USD}, amount: '${INCOME}', fee: null,
      from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)

  await app.at(`/money?month=${forMonth}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-basis-switch]') !== null`, 'the reading switch')
  expect(await app.page.eval<string>(`return ${BASIS} ?? ''`)).toBe('period')

  expect(await whereIncome(app, forMonth)).toBeGreaterThanOrEqual(INCOME)
  expect(await whereIncome(app, paid)).toBeLessThan(INCOME)

  await flip(app, 'money_date')
  expect(await whereIncome(app, forMonth)).toBeLessThan(INCOME)
  expect(await whereIncome(app, paid)).toBeGreaterThanOrEqual(INCOME)

  await flip(app, 'period')
  expect(await whereIncome(app, forMonth)).toBeGreaterThanOrEqual(INCOME)

  // The chip and the note go away only in a month the shifted income does not touch: there is nothing to switch.
  expect(await oneReading(app, forMonth)).toBe(false)
  expect(await oneReading(app, paid)).toBe(false)
  expect(await oneReading(app, monthBack(3))).toBe(true)
})

// BQ4: the reading is kept in the vault (`Settings.report_basis`): a flip is written, and after a lock and an unlock in
// a session that forgot it the Budget page opens on the same reading.
test('«По дате денег» is kept in the vault across a lock and an unlock', async ({ app }) => {
  await app.unlock()
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-basis-switch]') !== null`, 'the reading switch')
  await flip(app, 'money_date')
  await app.waitFor(
    `${CALL} return (await call('get_settings')).report_basis === 'money_date'`,
    'the reading in the vault',
  )

  const PINIA = `const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia;`
  // In place, not `app.unlock()`: that reloads a locked page, and the mock vault lives in the page's memory.
  await app.page.eval(`${PINIA} const vault = pinia._s.get('vault'); await vault.lock()
    pinia._s.get('report-basis').set('period'); await vault.unlock('/tmp/mock.wallet', 'secret'); return true`)
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return ${BASIS} === 'money_date'`, 'the switch on «По дате денег» after the unlock')

  // The mock lives on for the next tests: back to the default reading.
  await flip(app, 'period')
  await app.waitFor(
    `${CALL} return (await call('get_settings')).report_basis === 'period'`,
    'the default back in the vault',
  )
})

// Budget rework W3c: the demo month has operations paid for other months, so the page says what the reading changes,
// and the same line under the other reading says the opposite.
for (const width of [1280, 390] as const) {
  test(`the note under the reading bar tells what the switch changes at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.at('/money', { width })
    const note = `document.querySelector('[data-basis-note]')`
    const text = `return ${note}?.textContent.replace(/\\s+/g, ' ').trim() ?? ''`
    await app.waitFor(`return ${note} !== null`, 'the difference between the readings')
    const byPeriod = await app.page.eval<string>(text)
    expect(await app.page.eval<string>(`return ${note}.dataset.basis`)).toBe('period')
    expect(await app.exists('[data-basis-moved]')).toBe(true)
    expect(await app.exists('[data-basis-switch] [role="tab"]'), 'a setting is not a row of tabs').toBe(false)

    await flip(app, 'money_date')
    await app.waitFor(`return ${note}?.dataset.basis === 'money_date'`, 'the note of the other reading')
    expect(await app.page.eval<string>(text)).not.toBe(byPeriod)

    await flip(app, 'period')
  })
}

// Budget rework W3d: a flip of the reading shows what it changed («old → new» over the figures), and the count of
// operations under the reading bar opens exactly the operations the reading moves, each with its mark.
for (const width of [1280, 390] as const) {
  test(`a flip shows the changed figures and the link opens the moved operations at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.at('/money', { width })
    const note = `document.querySelector('[data-basis-note]')`
    await app.waitFor(`return ${note} !== null`, 'the difference between the readings')
    const income = `['[data-month-hero]', '[data-month-optional] [data-flow-caption]', '[data-month-mandatory] [data-mandatory-total]']
      .map((selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() ?? '').join('|')`
    const byPeriod = await app.page.eval<string>(`return ${income}`)

    await flip(app, 'money_date')
    await app.waitFor(`return document.querySelector('[data-basis-was]') !== null`, '«old → new» over a changed figure')
    const was = await app.page.eval<string>(`return document.querySelector('[data-basis-was]').textContent`)
    expect(was).toContain('→')
    await app.waitFor(`return ${income} !== ${JSON.stringify(byPeriod)}`, 'the income of the other reading')
    await app.waitFor(`return document.querySelector('[data-basis-was]') === null`, 'the old figures gone again')

    const count = Number(
      await app.page.eval<string>(`return document.querySelector('[data-basis-moved]').dataset.basisMoved`),
    )
    expect(count).toBeGreaterThanOrEqual(3)
    await app.click('[data-basis-moved]')
    const rows = `[...document.querySelectorAll('[data-moved-detail] [data-feed-row]')]`
    await app.waitFor(`return ${rows}.length === ${count}`, 'exactly the moved operations in the panel')
    expect(
      await app.page.eval<number>(`return ${rows}.filter((row) => row.querySelector('[data-tx-mark]')).length`),
    ).toBe(count)
    const titles = await app.page.eval<string>(`return document.querySelector('[data-moved-detail]').textContent`)
    // The demo's own three: a bonus for the month before, the internet for the next, an insurance spread over three.
    for (const name of ['Salary', 'Insurance']) expect(titles).toContain(name)
    expect(
      await app.exists(
        width === 390 ? '[data-flow-sheet] [data-moved-detail]' : '[data-flow-panel] [data-moved-detail]',
      ),
    ).toBe(true)

    await app.click('[data-basis-moved]')
    await app.waitFor(`return document.querySelector('[data-moved-detail]') === null`, 'the panel closed')
    await flip(app, 'period')
  })
}
