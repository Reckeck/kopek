import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const QUICK = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const quick = await import(urlOf('shared/lib/quick-add.ts'));`
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const COLOR = '#2f6fdb'

/** A coloured bank with a card of no colour of its own: the card wears the bank's (Q96). */
async function colouredBank(app: App, name: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = await call('create_store', { input: { kind: 'bank', color: '${COLOR}', note: '', name: '${name}', opening: { asset: ${RUB}, amount: '500' } } })
    await call('create_store', { input: { kind: 'bank', color: '', note: '', name: '${name} card', parent_id: bank.id, sub_type: 'card', binding: { asset: ${RUB} } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return bank.id`)
}

/** The badge of the first row matching `rows` whose text has `name`: its colour variable and computed colours. */
const look = (rows: string, icon: string, name: string) => `
  const row = [...document.querySelectorAll('${rows}')].find((node) => node.textContent.includes('${name}'))
  const badge = row?.querySelector('${icon}')
  if (!badge) return null
  const style = getComputedStyle(badge)
  return { color: badge.getAttribute('data-store-color'), ink: style.color, wash: style.backgroundColor }`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`${QUICK} quick.quickAddOpen.value = false; return true`)
  } finally {
    await app.close()
  }
})

test('an account colour tints its icon on «Капитал» and in the account picker; a card inherits it', async ({ app }) => {
  await app.unlock()
  await colouredBank(app, 'Q96 blue')
  await app.at('/capital?open=everyday', { width: 1280 })
  const capital = look('[data-store-row]', '[data-store-badge]', 'Q96 blue')
  await app.waitFor(`return (() => { ${capital} })() !== null`, 'the coloured account on «Капитал»')
  const bank = await app.page.eval<{ color: string; ink: string; wash: string }>(capital)
  expect(bank.color).toBe(COLOR)
  expect(bank.wash).not.toBe('rgba(0, 0, 0, 0)')
  expect(bank.ink).not.toBe(bank.wash)
  const card = await app.page.eval<{ color: string } | null>(
    look('[data-store-row]', '[data-store-badge]', 'Q96 blue card'),
  )
  expect(card?.color).toBe(COLOR)

  await app.page.eval(`${QUICK} quick.openQuickAdd({ kind: 'payment' }); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-add"] #quick-store') !== null`,
    'the quick form',
  )
  await app.click('[data-overlay="quick-add"] #quick-store')
  await app.waitFor(`return document.querySelector('[data-store-tree]') !== null`, 'the wallet picker')
  const picker = look('[data-store-tree] [data-tree-row]', '[data-store-color]', 'Q96 blue')
  await app.waitFor(`return (() => { ${picker} })() !== null`, 'the coloured account in the picker')
  const row = await app.page.eval<{ color: string; ink: string }>(picker)
  expect(row.color).toBe(COLOR)
  expect(row.ink).not.toBe('rgb(0, 0, 0)')
})
