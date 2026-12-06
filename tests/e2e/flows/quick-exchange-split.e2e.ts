// Owner Q125 (30.11): «можно получить деньги сразу на счёт в банке и сразу обналичить из 1 операции? — части». An
// exchange's «Получено» gets «+ Ещё счёт»: the total keeps the rate, each wallet gets its part, the list shows one row
// and the card lists both wallets. Q125 item 0: «Изменить» closes the card for the form instead of staying on top.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const PICKER = '[data-overlay="store-select"]'
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const TREE = `${IPC} const { flattenStoreTree } = await import('/src/shared/lib/store-tree.ts');
  const nodes = flattenStoreTree(await call('get_store_tree'));`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false;
      const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('en'); return true`,
    )
  } finally {
    await app.close()
  }
})

/** Pick a wallet in the field `selector`: the `nth` row of the picker whose text matches `pattern`; returns its text. */
async function pick(app: App, selector: string, pattern: string, nth = 0) {
  await app.click(selector)
  await app.waitFor(`return document.querySelector('${PICKER} [data-tree-row][aria-pressed]') !== null`, 'the wallets')
  const picked = await app.page.eval<string>(
    `const rows = [...document.querySelectorAll('${PICKER} [data-tree-row][aria-pressed]')].filter((entry) => /${pattern}/.test(entry.textContent));
    const row = rows[${nth}]; row?.click(); return row?.textContent ?? ''`,
  )
  expect(picked).toBeTruthy()
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the wallet picked')
}

/** USDT held by the wallet `id`, as the core books it. */
const usdtOf = (app: App, id: string) =>
  app.page.eval<number>(`${TREE}
    const node = nodes.find((entry) => entry.store.id === '${id}');
    return Number(node?.balances.find((entry) => entry.asset.symbol === 'USDT')?.quantity ?? 0)`)

test('Q125: 480 USDT received as 400 + 80 on two wallets → one row → the card shows both → each balance', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('ru'); return true`,
  )
  await app.at('/')
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.click(`${DIALOG} [data-kind="transfer"]`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the destination')
  await pick(app, `${DIALOG} #quick-store`, '₽')
  await pick(app, `${DIALOG} #quick-to-store`, 'USDT')
  await app.waitFor(`return document.querySelectorAll('${DIALOG} [data-exchange-side]').length === 2`, 'the exchange')
  await app.type(`${DIALOG} #quick-amount`, '45000')
  await app.type(`${DIALOG} #quick-got`, '480')

  // «+ Ещё счёт»: a second USDT wallet gets 80, the first keeps the rest.
  await app.click(`${DIALOG} [data-exchange-part-add]`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-part-store-0') !== null`, 'a part row')
  const first = await app.page.eval<string>(
    `return document.querySelector('${DIALOG} #quick-to-store')?.textContent ?? ''`,
  )
  await pick(app, `${DIALOG} #quick-part-store-0`, 'USDT', 1)
  const second = await app.page.eval<string>(
    `return document.querySelector('${DIALOG} #quick-part-store-0')?.textContent ?? ''`,
  )
  expect(second).not.toBe(first)
  await app.type(`${DIALOG} #quick-part-amount-0`, '80')
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-exchange-part-rest]')?.textContent.replace(/\\s/g, '').includes('400')`,
    '«На первый счёт: 400»',
  )
  await app.screenshot('q125-exchange-split-form')

  const before = await app.page.eval<Record<string, number>>(`${TREE}
    return Object.fromEntries(nodes.map((node) => [node.store.id, Number(node.balances.find((entry) => entry.asset.symbol === 'USDT')?.quantity ?? 0)]))`)

  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the exchange saved')
  const saved = await app.page.eval<string>(`${IPC}
    const tx = (await call('list_transactions', {})).find((entry) => entry.convert?.from.amount === '45000' && entry.convert?.to_parts?.length === 2)
    return tx ? JSON.stringify(tx) : ''`)
  expect(saved).toBeTruthy()
  const record = JSON.parse(saved).convert
  expect(record.to.amount).toBe('480')
  expect(record.to_parts.map((part: { amount: string }) => part.amount)).toEqual(['400', '80'])

  // Each wallet's balance grew by its own part.
  const [firstId, secondId] = record.to_parts.map((part: { store_id: string }) => part.store_id)
  expect((await usdtOf(app, firstId)) - (before[firstId] ?? 0)).toBeCloseTo(400)
  expect((await usdtOf(app, secondId)) - (before[secondId] ?? 0)).toBeCloseTo(80)

  // One row in Operations: «… → A + B», one line for the two wallets.
  await app.at('/money/operations')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tx-line]')].some((line) => line.textContent.includes(' + '))`,
    'the row naming both wallets',
  )
  const lines = await app.page.eval<number>(
    `return [...document.querySelectorAll('[data-tx-line]')].filter((line) => line.textContent.includes(' + ')).length`,
  )
  expect(lines).toBe(1)
  await app.screenshot('q125-exchange-split-row')

  // The card lists both wallets with their sums.
  await app.page.eval(
    `const { openTxDetails } = await import('/src/shared/lib/tx-details.ts'); openTxDetails(JSON.parse(${JSON.stringify(saved)})); return true`,
  )
  await app.waitFor(`return document.querySelectorAll('[data-tx-card-part]').length === 2`, 'both parts on the card')
  await app.screenshot('q125-exchange-split-card')

  // «Изменить» closes the card and the form keeps the part.
  await app.click('[data-tx-card-edit]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-part-amount-0') !== null`,
    'the edit with its part',
  )
  await app.waitFor(
    `return document.querySelector('[data-overlay="tx-card"]') === null`,
    'the card closed for the edit',
  )
  expect(await app.value(`${DIALOG} #quick-part-amount-0`)).toMatch(/80/)
})
