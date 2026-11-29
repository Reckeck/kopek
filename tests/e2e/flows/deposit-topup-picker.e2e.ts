// Owner Q106: a deposit closed for top-ups by the operation's date stays in quick add's «Куда», disabled with the reason;
// with the date back inside its window it is picked again.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const OPENER = `const { openQuickAdd, quickAddOpen } = await import('/src/shared/lib/quick-add.ts');`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`${OPENER} quickAddOpen.value = false; return true`)
  } finally {
    await app.close()
  }
})

/** The «Q106 cushion» line of the open «Куда» list: whether it is disabled and its text. */
const cushionRow = (app: App) =>
  app.page.eval<{ disabled: boolean; text: string } | null>(`
    const row = [...document.querySelectorAll('[data-tree-row]')].find((node) => node.textContent.includes('Q106 cushion'))
    return row ? { disabled: row.disabled, text: row.textContent } : null`)

async function openTransfer(app: App, card: string, timestamp: string) {
  await app.page.eval(
    `${OPENER} openQuickAdd({ kind: 'transfer', storeId: '${card}', timestamp: '${timestamp}' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the transfer form')
  await app.click(`${DIALOG} #quick-to-store`)
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tree-row]')].some((node) => node.textContent.includes('Q106 cushion'))`,
    'the deposit in «Куда»',
  )
}

test('Q106: a deposit closed for top-ups is disabled in «Куда» with the reason, selectable inside its window', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const ids = await app.page.eval<{ deposit: string; card: string; inside: string }>(`${CALL}
    const bank = await call('create_store', { input: { name: 'Q106 bank', kind: 'bank', color: '', note: '' } })
    const sub = (name, subType) => call('create_store', { input: { name, kind: 'bank', color: '', note: '', parent_id: bank.id,
      sub_type: subType, binding: { asset: ${RUB} } } })
    const card = await sub('Q106 card', 'card')
    const deposit = await sub('Q106 cushion', 'deposit')
    const opened = new Date(); opened.setMonth(opened.getMonth() - 3)
    await call('set_deposit_terms', { input: { store_id: deposit.id, terms: { rates: [{ from: '2026-01-01', rate: '16' }],
      capitalization: 'monthly', opened_at: opened.toISOString().slice(0, 10), term_months: 12, topup_months: 1,
      auto_accrue: false, pds: null } } })
    ${REFRESH}
    const inside = new Date(opened); inside.setDate(inside.getDate() + 10); inside.setHours(12)
    return { deposit: deposit.id, card: card.id, inside: inside.toISOString() }`)

  await app.at('/')
  await openTransfer(app, ids.card, new Date().toISOString())
  const closed = await cushionRow(app)
  expect(closed?.disabled).toBe(true)
  expect(closed?.text).toContain('Пополнение закрыто с')
  await app.screenshot('q106-topup-closed-picker')

  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
  await app.page.eval(`${OPENER} quickAddOpen.value = false; return true`)
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'quick add to close')
  await openTransfer(app, ids.card, ids.inside)
  const open = await cushionRow(app)
  expect(open?.disabled).toBe(false)
  expect(open?.text).not.toContain('Пополнение закрыто')
  await app.page.eval(
    `[...document.querySelectorAll('[data-tree-row]')].find((node) => node.textContent.includes('Q106 cushion')).click(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-to-store')?.textContent.includes('Q106 cushion')`,
    'the deposit picked',
  )
})
