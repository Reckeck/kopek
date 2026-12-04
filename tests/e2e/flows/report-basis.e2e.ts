import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const USD = `{ symbol: 'USD', name: 'USD', coingecko_id: null, chain: 'fiat', contract: null, quote: 'USD' }`
/** Far above any month of the demo, so «Куда делись …» shows whether the income counts in a month. */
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

const TITLE = `document.querySelector('[data-budget-where] h2')`
const SETTLED = `const { queryClient } = await import('/src/app/providers/query/index.ts')
  return queryClient.isFetching() === 0 && /\\d/.test(${TITLE}?.textContent ?? '')`

/** The income of «Куда делись {amount}» of the Budget's month, in whole units, once every query has landed. */
async function whereIncome(app: App, month: string): Promise<number> {
  await app.page.eval(
    `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.replace('/money?month=${month}'); return true`,
  )
  await app.waitFor(
    `if (document.querySelector('[data-budget-past]') === null) return false; ${SETTLED}`,
    `«Куда делись» of ${month}`,
  )
  const text = await app.page.eval<string>(`return ${TITLE}?.textContent ?? ''`)
  return Number(text.replace(/[^\d]/g, ''))
}

const TAB = (basis: string) => `[data-basis-switch] [role="tab"][id$="-trigger-${basis}"]`

async function flip(app: App, basis: 'period' | 'money_date') {
  // A Reka tab turns on `mousedown` of the main button, as a pointer press does.
  await app.page.eval(
    `document.querySelector('${TAB(basis)}').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${TAB(basis)}')?.getAttribute('data-state') === 'active'`,
    `the switch on ${basis}`,
  )
}

const HINT = `document.querySelector('[data-basis-same]')`

/** The month's page once every query has landed, then whether the «both readings match» hint shows. */
async function sameHint(app: App, month: string): Promise<boolean> {
  await whereIncome(app, month)
  await app.waitFor(
    `const { queryClient } = await import('/src/app/providers/query/index.ts'); return queryClient.isFetching() === 0`,
    `the readings of ${month}`,
  )
  return app.page.eval<boolean>(`return ${HINT} !== null`)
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
  expect(
    await app.page.eval<string>(`return document.querySelector('${TAB('period')}')?.getAttribute('data-state') ?? ''`),
  ).toBe('active')

  expect(await whereIncome(app, forMonth)).toBeGreaterThanOrEqual(INCOME)
  expect(await whereIncome(app, paid)).toBeLessThan(INCOME)

  await flip(app, 'money_date')
  expect(await whereIncome(app, forMonth)).toBeLessThan(INCOME)
  expect(await whereIncome(app, paid)).toBeGreaterThanOrEqual(INCOME)

  await flip(app, 'period')
  expect(await whereIncome(app, forMonth)).toBeGreaterThanOrEqual(INCOME)

  // The hint says the readings agree only in a month the shifted income does not touch.
  expect(await sameHint(app, forMonth)).toBe(false)
  expect(await sameHint(app, paid)).toBe(false)
  expect(await sameHint(app, monthBack(3))).toBe(true)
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
  await app.waitFor(
    `return document.querySelector('${TAB('money_date')}')?.getAttribute('data-state') === 'active'`,
    'the switch on «По дате денег» after the unlock',
  )

  // The mock lives on for the next tests: back to the default reading.
  await flip(app, 'period')
  await app.waitFor(
    `${CALL} return (await call('get_settings')).report_basis === 'period'`,
    'the default back in the vault',
  )
})
