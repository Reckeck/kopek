// T108 (spec redesign-b v3.4, ADR 06; boards «Date — plan or in transit», «In transit options», «Quick add — transfer in
// transit»): «Деньги в пути» 100 000 from a card to a deposit writes an expected item, not an operation; × makes the
// form an ordinary one again.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const DIALOG = '[data-overlay="quick-add"]'

async function stores(app: App, tag: string): Promise<{ card: string; deposit: string }> {
  return JSON.parse(
    await app.page.eval<string>(`${CALL}
      const bank = (name, amount) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount } } })
      const card = await bank('${tag} card', '150000')
      const deposit = await bank('${tag} deposit', '1')
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return JSON.stringify({ card: card.id, deposit: deposit.id })`),
  )
}

async function openTransfer(app: App, from: string, to: string) {
  await app.page.eval(`const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
    openQuickAdd({ kind: 'transfer', storeId: '${from}', toStoreId: '${to}', amount: '100000' })
    return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-chips]') !== null`, 'the quick add')
}

const transfersBetween = (app: App, from: string, to: string) =>
  app.page.eval<number>(`${CALL}
    const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
    const all = await call('list_transactions', { filter: emptyTxFilter({ kinds: ['transfer'] }) })
    return all.filter((tx) => tx.transfer?.from?.store === '${from}' && tx.transfer?.to?.store === '${to}').length`)

for (const width of [390, 1280] as const) {
  test(`«Деньги в пути» 100 000 card → deposit is an expected item, not an operation (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const { card, deposit } = await stores(app, `T108 ${width}`)
    await app.at('/', { width })
    await openTransfer(app, card, deposit)
    await app.click(`${DIALOG} [data-date-chip="${width === 390 ? 'day' : 'other'}"]`)
    await app.click('[data-quick-expected-entry="in_transit"]')
    await app.waitFor(`return document.querySelector('[data-quick-expected-window]') !== null`, 'the window sheet')
    await app.click('[data-quick-expected-days="3"]')
    await app.click('[data-quick-expected-done]')
    await app.waitFor(
      `return /В пути/.test(document.querySelector('${DIALOG} [data-quick-expected-chip]')?.textContent ?? '')`,
      'the chip',
    )
    expect(await app.text(`${DIALOG} [data-quick-expected-note]`)).toMatch(/капитал тот же/)
    expect(await app.text('[data-quick-add-submit]')).toBe('Отправил')
    if (width === 390) await app.screenshot('t108-in-transit-390')
    await app.click('[data-quick-add-submit]')
    await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add closed')
    const items = JSON.parse(
      await app.page.eval<string>(
        `${CALL} return JSON.stringify((await call('list_expected')).filter((item) => item.to_store_id === '${deposit}'))`,
      ),
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      kind: 'transfer',
      state: 'in_transit',
      amount: '100000',
      from: { store: card },
      own_money: true,
    })
    expect(await transfersBetween(app, card, deposit)).toBe(0)
  })
}

test('× on the state chip makes it an ordinary transfer again', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { card, deposit } = await stores(app, 'T108 x')
  await app.at('/', { width: 1280 })
  await openTransfer(app, card, deposit)
  await app.click(`${DIALOG} [data-date-chip="other"]`)
  await app.click('[data-quick-expected-entry="planned"]')
  await app.waitFor(
    `return /Запланировано/.test(document.querySelector('${DIALOG} [data-quick-expected-chip]')?.textContent ?? '')`,
    'the plan chip',
  )
  expect(await app.text('[data-quick-add-submit]')).toBe('Запланировать')
  await app.click(`${DIALOG} [data-quick-expected-clear]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-date-chip="today"]') !== null`,
    'the date chips back',
  )
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add closed')
  expect(await transfersBetween(app, card, deposit)).toBe(1)
})
