import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

async function bank(app: App, name: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = await call('create_store', { input: { name: '${name}', kind: 'bank', color: '', note: '' } })
    ${REFRESH}
    return bank.id`)
}

/** The bits of a store the scenarios read back from the backend. */
interface SavedStore {
  id: string
  sub_type: string | null
  deposit?: { rates: { from: string; rate: string }[]; auto_accrue: boolean }
}

const storeNamed = (app: App, name: string) =>
  app.page.eval<SavedStore | null>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === '${name}') ?? null`,
  )

// Owner Q69: a savings sub-account made with its rate shows «Проценты» on its page.
test('«Новый субсчёт» «Накопительный» with 16 % opens a page with «Проценты» at that rate', async ({ app }) => {
  await app.unlock()
  const id = await bank(app, 'Q69 bank')
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.click('[data-account-action="sub-account"]')
  await app.waitFor(`return document.querySelector('[data-new-sub-account]') !== null`, 'the new sub-account form')
  await app.click('[data-new-sub-account-template]')
  await app.clickText('[data-overlay="option-picker"] button', '^Savings')
  await app.waitFor(`return document.querySelector('[data-new-sub-account-terms]') !== null`, 'the terms section')
  await app.type('#new-sub-account-name', 'Q69 savings')
  await app.type('#new-sub-account-rate', '16')
  await app.click('[data-overlay="new-sub-account"] [data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-overlay="new-sub-account"]') === null`, 'the form closed')

  const savings = await storeNamed(app, 'Q69 savings')
  expect(savings?.sub_type).toBe('savings')
  expect(savings?.deposit?.rates.map((period) => period.rate)).toEqual(['16'])
  await app.at(`/stores/${savings?.id}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-account-card="deposit"] [data-deposit-row]') !== null`,
    '«Проценты»',
  )
  expect(await app.text('[data-account-card="deposit"]')).toContain('16')
  expect(await app.exists('[data-account-terms]')).toBe(true)
})

test('a new rate from a day joins the history, and the auto-accrual switch saves at once', async ({ app }) => {
  await app.unlock()
  const id = await bank(app, 'Q69 rates')
  const savingsId = await app.page.eval<string>(`${CALL}
    const store = await call('create_store', { input: { name: 'Q69 rates savings', kind: 'bank', color: '', note: '', parent_id: '${id}',
      sub_type: 'savings', binding: { asset: ${RUB} } } })
    await call('set_deposit_terms', { input: { store_id: store.id, terms: { rates: [{ from: '2026-01-01', rate: '12' }],
      capitalization: 'monthly', opened_at: null, term_months: null, auto_accrue: false, pds: null } } })
    ${REFRESH}
    return store.id`)
  await app.at(`/stores/${savingsId}`, { width: 390 })
  await app.click('[data-terms-rate]')
  await app.waitFor(`return document.querySelectorAll('[data-deposit-rate-row]').length === 1`, 'the rate history')
  await app.type('#deposit-rate', '18')
  await app.click('[data-overlay="deposit-rates"] [data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-overlay="deposit-rates"]') === null`, 'the dialog closed')
  const rates = (await storeNamed(app, 'Q69 rates savings'))?.deposit?.rates ?? []
  expect(rates.map((period) => period.rate)).toEqual(['12', '18'])
  expect(rates[0].from).toBe('2026-01-01')
  await app.waitFor(
    `return document.querySelector('[data-account-card="deposit"]')?.textContent.includes('18')`,
    'the new rate in «Проценты»',
  )

  await app.click('#deposit-auto-accrue')
  await app.waitFor(
    `${CALL} return (await call('list_stores')).find((store) => store.id === '${savingsId}')?.deposit?.auto_accrue === true`,
    'auto-accrual on',
  )
})

// Owner Q95: «Сделай календарём» — a deposit's «Закрывается» is a day from the calendar (12 months by default, quick
// terms inside), stored as the whole months from «Открыт»; the term reads under the day.
test('«Вклад» closes 12 months after «Открыт» by default, «24 мес.» in the calendar stores 24 months', async ({
  app,
}) => {
  await app.unlock()
  const id = await bank(app, 'Q95 bank')
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.click('[data-account-action="sub-account"]')
  await app.waitFor(`return document.querySelector('[data-new-sub-account]') !== null`, 'the new sub-account form')
  await app.click('[data-new-sub-account-template]')
  await app.clickText('[data-overlay="option-picker"] button', '^Deposit')
  await app.waitFor(`return document.querySelector('[data-deposit-closes]') !== null`, '«Закрывается»')
  expect(await app.exists('#new-sub-account-months')).toBe(false)
  expect(await app.text('[data-deposit-closes] [data-date-row-hint]')).toContain('1 year')
  await app.type('#new-sub-account-name', 'Q95 deposit')
  await app.type('#new-sub-account-rate', '17')
  await app.click('#new-sub-account-closes')
  await app.waitFor(`return document.querySelector('[data-date-presets]') !== null`, 'the quick terms')
  await app.clickText('[data-date-presets] button', '^24')
  await app.waitFor(`return document.querySelector('[data-date-presets]') === null`, 'the calendar closed')
  expect(await app.text('[data-deposit-closes] [data-date-row-hint]')).toMatch(/2 year/)
  await app.screenshot('q95-new-deposit-1280')
  await app.click('[data-overlay="new-sub-account"] [data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-overlay="new-sub-account"]') === null`, 'the form closed')
  const months = await app.page.eval<number | null>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === 'Q95 deposit')?.deposit?.term_months ?? null`,
  )
  expect(months).toBe(24)
})
