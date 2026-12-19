// T110 (boards Portfolio — in transit, Account — planned and expected, Goal — expects transit): own money on the way
// is a «В пути» line of «Капитал», outside money waits apart outside the capital; the account lists its items and what
// it will hold after each.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A card, a deposit closing on its way to the card (250 000) and a refund of 12 990 the card waits for. */
async function waiting(app: App, tag: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = (name, purpose) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, purpose, opening: { asset: ${RUB}, amount: '64000' } } })
    const card = await bank('${tag} card', 'everyday')
    const deposit = await bank('${tag} deposit', 'savings')
    const item = (patch) => call('create_expected', { input: { kind: 'deposit_close', from: { store: deposit.id }, to_store_id: card.id,
      asset: ${RUB}, amount: '250000', earliest: '2026-12-02', latest: '2027-01-21', state: 'in_transit', note: '', ...patch } })
    await item({})
    await item({ kind: 'refund', from: null, amount: '12990', state: 'planned', earliest: '2026-12-20', latest: '2026-12-20', note: '${tag} refund' })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return card.id`)
}

test('the account lists what it waits for and what it will hold after each', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const card = await waiting(app, 'T110a')
  await app.at(`/stores/${card}`, { width: 390 })
  await app.waitFor(
    `return document.querySelectorAll('[data-expected-around] [data-expected-row]').length === 2`,
    'two rows',
  )
  const steps = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-balance-step]')].map((node) => node.textContent.replace(/\\s/g, '')).join('|')`,
  )
  expect(steps).toMatch(/76990/)
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-expected-around] [data-expected-all]')?.getAttribute('href') ?? ''`,
    ),
  ).toBe('/money/upcoming')
  expect(steps).toMatch(/326990/)
  await app.page.eval(`document.querySelector('[data-expected-around]').scrollIntoView(); return true`)
  await app.screenshot('t110-account-390')
})

test('«Капитал» shows own money on the way as «В пути» and outside money apart', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await waiting(app, 'T110b')
  await app.at('/capital', { width: 390 })
  await app.waitFor(
    `return (document.querySelector('[data-capital-transit]')?.textContent ?? '').includes('deposit')`,
    '«В пути» from the deposit',
  )
  await app.waitFor(
    `return (document.querySelector('[data-capital-outside]')?.textContent ?? '').includes('T110b refund')`,
    '«Не в капитале» with the refund',
  )
  await app.page.eval(`document.querySelector('[data-capital-transit]').scrollIntoView(); return true`)
  await app.screenshot('t110-capital-390')
})
