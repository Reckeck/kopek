// T86 (spec redesign-b B8-B11): «Разложить по счетам» of a saved salary — 60 000 to a card and 40 000 to savings make
// two linked transfers and the badge says «Разложено полностью»; «Отменить» in the toast removes them.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const SHEET = '[data-overlay="income-split"]'

async function salary(app: App, tag: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    const main = await bank('${tag} Salary card')
    await bank('${tag} Card')
    await bank('${tag} Savings')
    const common = { timestamp: new Date().toISOString(), comment: 'T86 salary', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, no_period_rule: true }
    const tx = await call('add_transaction', { input: { type: 'topup', common, store_id: main.id, asset: ${RUB}, amount: '100000', fee: null,
      from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } }).catch((err) => { throw new Error(JSON.stringify(err)) })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return tx.topup.meta.id`)
}

/** The amounts of the income's linked transfers, sorted. */
const linked = (app: App, id: string) =>
  app.page
    .eval<string>(
      `${CALL} return JSON.stringify((await call('list_transactions')).filter((tx) => tx.transfer?.meta.income_ref === '${id}').map((tx) => Number(tx.transfer.amount)).sort((left, right) => left - right))`,
    )
    .then((text) => JSON.parse(text) as number[])
const LEFT = `${SHEET} [data-income-split-left]`
const badgeSays = (app: App, text: string) =>
  app.waitFor(
    `return document.querySelector('${LEFT}')?.textContent?.replace(/\\s+/g, ' ').includes('${text}')`,
    `the badge «${text}»`,
  )

/** Open the sheet from the card, 60 000 to «<tag> Card», the rest to «<tag> Savings», and save. */
async function splitSixtyForty(app: App, id: string, tag: string) {
  await app.at(`/money/operations?open=tx:${id}`, { width: 1280 })
  await app.click('[data-tx-card-split]')
  await app.waitFor(`return document.querySelector('${SHEET} [data-income-split-row]') !== null`, 'the split sheet')
  await pickStore(app, 0, `${tag} Card`)
  await app.type(`${SHEET} #income-split-amount-0`, '60000')
  await badgeSays(app, 'Осталось разложить 40 000')
  await app.click(`${SHEET} [data-income-split-add]`)
  await pickStore(app, 1, `${tag} Savings`)
  await app.click(`${SHEET} [data-income-split-fill]`)
  await badgeSays(app, 'Разложено полностью')
  await app.click(`${SHEET} [data-income-split-save]`)
  await app.waitFor(`return document.querySelector('${SHEET}') === null`, 'the sheet to close')
}

async function pickStore(app: App, index: number, name: string) {
  await app.click(`${SHEET} #income-split-store-${index}`)
  const row = `[...document.querySelectorAll('[data-tree-row]:not([disabled])')].find((node) => node.textContent.includes('${name}'))`
  await app.waitFor(`return Boolean(${row})`, `the account ${name}`)
  await app.page.eval(`${row}.click(); return true`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
}

test('a salary of 100 000 split 60 000 + 40 000 makes two linked transfers; undo removes them', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const tag = 'T86a'
  const id = await salary(app, tag)
  await splitSixtyForty(app, id, tag)
  expect(await linked(app, id)).toEqual([40000, 60000])
  await app.waitFor(`return document.querySelector('[data-tx-card-parts]') !== null`, 'the parts in the card')
  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(
    `${CALL} return (await call('list_transactions')).every((tx) => tx.transfer?.meta.income_ref !== '${id}')`,
    'the transfers gone after undo',
  )
})

test('«Изменить раскладку» 60 000 → 50 000 sends the rest to savings; «Отменить раскладку» removes the transfers', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const tag = 'T86b'
  const id = await salary(app, tag)
  await splitSixtyForty(app, id, tag)
  await app.waitFor(`return document.querySelector('[data-tx-card-parts-edit]') !== null`, 'the parts in the card')

  await app.click('[data-tx-card-parts-edit]')
  await app.waitFor(
    `return document.querySelectorAll('${SHEET} [data-income-split-row]').length === 2`,
    'the stored rows',
  )
  await app.page.eval(`document.querySelector('${SHEET} #income-split-amount-0').select(); return true`)
  await app.type(`${SHEET} #income-split-amount-0`, '50000')
  await badgeSays(app, 'Осталось разложить 10 000')
  await app.click(`${SHEET} [data-income-split-fill]`)
  await badgeSays(app, 'Разложено полностью')
  await app.click(`${SHEET} [data-income-split-save]`)
  await app.waitFor(`return document.querySelector('${SHEET}') === null`, 'the sheet to close')
  expect(await linked(app, id)).toEqual([50000, 50000])

  // A linked transfer is deleted only through its income: its own card says why.
  const transfer = await app.page.eval<string>(
    `${CALL} return (await call('list_transactions')).find((tx) => tx.transfer?.meta.income_ref === '${id}').transfer.meta.id`,
  )
  await app.at(`/money/operations?open=tx:${transfer}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-card-linked]') !== null`, 'the reason under the buttons')
  expect(await app.exists('[data-tx-card-delete][disabled]')).toBe(true)
  await app.at(`/money/operations?open=tx:${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-card-parts-undo]') !== null`, 'the income card')

  await app.click('[data-tx-card-parts-undo]')
  await app.click('[data-confirm-action]')
  await app.waitFor(
    `${CALL} return (await call('list_transactions')).every((tx) => tx.transfer?.meta.income_ref !== '${id}')`,
    'the transfers gone',
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-split]') !== null`, '«Разложить по счетам» back')
})

test('a 50 % row resolves to 50 000 and the rest stays; rows over the income are red and nothing is booked', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const tag = 'T86c'
  const id = await salary(app, tag)
  await app.at(`/money/operations?open=tx:${id}`, { width: 1280 })
  await app.click('[data-tx-card-split]')
  await app.waitFor(`return document.querySelector('${SHEET} [data-income-split-row]') !== null`, 'the split sheet')
  await pickStore(app, 0, `${tag} Card`)

  await app.type(`${SHEET} #income-split-amount-0`, '120000')
  await badgeSays(app, 'Больше дохода на 20 000')
  await app.click(`${SHEET} [data-income-split-save]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-income-split-over]') !== null`,
    'the overrun message',
  )
  expect(await linked(app, id)).toEqual([])

  const percent = `${SHEET} [data-income-split-kind="0"] [role="tab"][id$="-trigger-percent"]`
  await app.page.eval(
    `document.querySelector('${percent}').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${SHEET} input#income-split-amount-0')?.value === ''`,
    'the share field',
  )
  await app.type(`${SHEET} #income-split-amount-0`, '50')
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-income-split-resolved]')?.textContent?.replace(/\\s+/g, ' ').includes('50 000')`,
    'the share resolved to 50 000',
  )
  await badgeSays(app, 'Осталось разложить 50 000')
  await app.click(`${SHEET} [data-income-split-save]`)
  await app.waitFor(`return document.querySelector('${SHEET}') === null`, 'the sheet to close')
  expect(await linked(app, id)).toEqual([50000])
})
