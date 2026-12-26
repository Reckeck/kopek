// Quick add: a hand-picked currency stays when the account changes (a hint when the new one cannot hold it), and the
// form never starts on an exchange sub-account.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const CURRENCY = `${DIALOG} button[data-money-currency]`
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const BASE = `{ color: '', note: '', parent_id: null, sub_type: null, binding: null, purpose: null, liability: null,
  contact_id: null, custody: null, property: null, secured_by: null, provider: null, margin: null }`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

/** Cash with roubles and a card bound to roubles. */
async function twoAccounts(app: App, tag: string): Promise<{ cash: string; card: string }> {
  return app.page.eval(
    `${IPC}
     const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
     const base = ${BASE}
     const cash = await call('create_store', { input: { ...base, name: 'Cash ${tag}', kind: 'cash', opening: { asset: rub, amount: '5000' },
       card: null, currency: 'RUB' } })
     const bank = await call('create_store', { input: { ...base, name: 'Bank ${tag}', kind: 'bank', opening: null,
       card: { name: '', currency: 'rub' } } })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     const tree = await call('get_store_tree')
     const flat = (nodes) => nodes.flatMap((node) => [node, ...flat(node.children)])
     return { cash: cash.id, card: flat(tree).find((node) => node.store.parent_id === bank.id)?.store.id ?? '' }`,
  )
}

async function pickCurrency(app: App, code: string) {
  await app.click(CURRENCY)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `const box = document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]'); box.querySelector('input').id = 'qp-search'; return true`,
  )
  await app.type('#qp-search', code.toLowerCase())
  await app.clickText('[role="option"]', `^\\W*${code.toLowerCase()}`)
  await app.waitFor(`return document.querySelector('${DIALOG} button[data-money-currency="${code}"]') !== null`, code)
}

/** The card of a bank, found by the picker's search (a bank is a folder row until opened). */
async function pickCard(app: App, bank: string) {
  await app.click(`${DIALOG} #quick-store`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') !== null`, 'the wallet list')
  await app.page.eval(
    `const box = document.querySelector('[data-tree-row]').closest('[role="dialog"]'); box.querySelector('input').id = 'qp-wallet-search'; return true`,
  )
  await app.type('#qp-wallet-search', bank)
  await app.waitFor(`return document.querySelector('[data-tree-row][aria-pressed]') !== null`, 'the card row')
  await app.page.eval(`document.querySelector('[data-tree-row][aria-pressed]').click(); return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('${bank}')`, bank)
}

const currencyButton = (app: App) =>
  app.page.eval<string>(
    `return document.querySelector('${DIALOG} [data-money-currency]')?.getAttribute('data-money-currency') ?? ''`,
  )

for (const width of [390, 360, 1280] as const) {
  test(`a picked currency stays on another account, a top-up on a card says it cannot hold it, ${width}px`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    const { cash } = await twoAccounts(app, String(width))
    await app.at('/', { width })
    await app.page.eval(
      `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts'); openQuickAdd({ storeId: '${cash}' }); return true`,
    )
    await app.waitFor(`return document.querySelector('${CURRENCY}') !== null`, 'the currency button')
    await pickCurrency(app, 'USD')

    // The card is bound to roubles: an expense there names its price in dollars, the pick stays.
    await pickCard(app, `Bank ${width}`)
    await app.waitFor(`return document.querySelector('${DIALOG} [data-money-currency="USD"]') !== null`, 'USD kept')
    expect(await currencyButton(app)).toBe('USD')
    expect(await app.exists(`${DIALOG} [data-quick-pick-hint] [data-slot="field-description"]`)).toBe(false)

    // A top-up cannot put dollars on it: the pick stays, one line says why.
    await app.click(`${DIALOG} [data-kind="topup"]`)
    await app.waitFor(
      `return document.querySelector('${DIALOG} [data-quick-pick-hint]')?.textContent.includes('USD')`,
      'the hint',
    )
    expect(
      await app.page.eval<string>(
        `return document.querySelector('${DIALOG} [data-money-currency]')?.getAttribute('data-money-currency') ?? ''`,
      ),
    ).toBe('USD')
    const fits = await app.page.eval<{ page: number[]; sheet: number[] }>(
      `const page = document.scrollingElement; const sheet = document.querySelector('${DIALOG}');
       return { page: [page.scrollWidth, page.clientWidth], sheet: [sheet.scrollWidth, sheet.clientWidth] }`,
    )
    expect(fits.page[0]).toBeLessThanOrEqual(fits.page[1])
    expect(fits.sheet[0]).toBeLessThanOrEqual(fits.sheet[1])
    await app.screenshot(`qa-pick-hint-${width}`)
  })
}

test('a crypto price picked on a card is reset on cash, and one line says why', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { card } = await twoAccounts(app, 'drop')
  await app.at('/', { width: 390 })
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts'); openQuickAdd({ storeId: '${card}' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${CURRENCY}') !== null`, 'the currency button')
  await pickCurrency(app, 'USDT')
  await pickCard(app, 'Cash drop')
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-pick-hint]')?.textContent.includes('USDT')`,
    'the reset hint',
  )
  expect(await currencyButton(app)).toBe('RUB')
  await app.screenshot('qa-price-dropped-390')
})

test('quick add never starts on an exchange sub-account, even the one used last', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const spot = await app.page.eval<string>(
    `${IPC}
     const base = ${BASE}
     const exchange = await call('create_store', { input: { ...base, name: 'Bybit QP', kind: 'exchange', opening: null, card: null } })
     const spot = await call('create_store', { input: { ...base, name: 'Spot QP', kind: 'exchange', parent_id: exchange.id, opening: null, card: null } })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     localStorage.setItem('quick-add.store', spot.id)
     return spot.id`,
  )
  expect(spot).not.toBe('')
  await app.at('/')
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  expect(await app.text(`${DIALOG} #quick-store`)).not.toContain('Spot QP')
  expect(await app.text(`${DIALOG} #quick-store`)).not.toContain('Bybit QP')
})
