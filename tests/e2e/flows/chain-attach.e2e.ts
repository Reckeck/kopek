// Owner Q79 (29.11): «Добавь возможность привязывать операции к уже созданным связям». An operation joins an existing
// chain from its card, a chain card takes more operations from the journal, and picked rows go into a chain at once.
import { type App, expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
/** The demo's two chains (`demo-chains.ts`). */
const CASH_OUT = 'mock-flow-cash-out'

/** The chain of the operation with this id, `''` outside one. */
const flowOf = (app: App, id: string) =>
  app.page.eval<string>(`${IPC}
    const tx = (await call('list_transactions', {})).find((entry) => JSON.stringify(entry).includes('"id":"${id}"'))
    return JSON.stringify(tx).match(/"flow_id":"([^"]+)"/)?.[1] ?? ''`)

/** Ids of operations outside any chain: payments, newest first. */
const loose = (app: App) =>
  app.page.eval<string[]>(`${IPC}
    return (await call('list_transactions', {}))
      .filter((entry) => 'payment' in entry && !entry.payment.meta.flow_id)
      .map((entry) => entry.payment.meta.id)`)

test('Q79: an operation joins an existing chain from its card, and the chain card shows it', async ({ app }) => {
  await app.unlock()
  await app.at('/money/operations', { width: 1280 })
  const [id] = await loose(app)
  await app.page.eval(`${IPC}
    const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
    openTxDetails((await call('list_transactions', {})).find((entry) => entry.payment?.meta.id === '${id}'))
    return true`)
  await app.click('[data-tx-card-chain-add]')
  await app.waitFor(
    `return document.querySelectorAll('[data-chain-pick-row]').length >= 2`,
    'both chains in the picker',
  )
  // Each chain says what its steps are: «Перевод → Оплата · 2 operations · …».
  expect(await app.text(`[data-chain-pick-row="${CASH_OUT}"]`)).toMatch(/→.*·.*·/)
  await app.click(`[data-chain-pick-row="${CASH_OUT}"]`)
  await app.waitFor(`return document.querySelector('[data-tx-chain-card]') !== null`, 'the chain card')
  expect(await flowOf(app, id)).toBe(CASH_OUT)
  await app.waitFor(
    `return document.querySelectorAll('[data-tx-chain-card] [data-tx-chain-step]').length >= 3`,
    'the operation among the chain steps',
  )
})

test('Q79: «Add an operation» of a chain card asks for a pick, then adds the ticked one', async ({ app }) => {
  await app.unlock()
  await app.at('/money/operations', { width: 1280 })
  await app.page.eval(`${IPC}
    const { openTxChain } = await import('/src/shared/lib/tx-details.ts')
    const flow = (await call('list_flows', {})).find((entry) => entry.flow_id === '${CASH_OUT}')
    openTxChain(flow.links[0].tx, flow.flow_id)
    return true`)
  await app.click('[data-tx-chain-add]')
  await app.waitFor(`return document.querySelector('[data-chain-ops-row]') !== null`, 'operations to pick')
  // Rule 13: «Add» stays active; pressed with nothing ticked, it says why under the list.
  await app.click('button[form="chain-add-ops-form"]')
  await app.waitFor(
    `return /хотя бы одну|at least one/i.test(document.querySelector('[data-overlay="chain-add-ops"]')?.textContent ?? '')`,
    'the error',
  )
  const id = await app.page.eval<string>(`return document.querySelector('[data-chain-ops-row]').dataset.chainOpsRow`)
  await app.click(`[data-chain-ops-row="${id}"] button[role="checkbox"]`)
  await app.click('button[form="chain-add-ops-form"]')
  await app.waitFor(`return document.querySelector('[data-overlay="chain-add-ops"]') === null`, 'the picker to close')
  expect(await flowOf(app, id)).toBe(CASH_OUT)
})

test('Q79: picked rows go into an existing chain from the selection bar', async ({ app }) => {
  await app.unlock()
  const ids = await loose(app)
  // Date-proof: the list opens over the days of the two newest loose payments, not the current month (on the 1st
  // that month holds only today's operations).
  const [from, to] = await app.page.eval<[string, string]>(`${IPC}
    const day = (stamp) => { const at = new Date(stamp); return at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0') }
    const stamps = (await call('list_transactions', {})).filter((entry) => ${JSON.stringify(ids.slice(0, 2))}.includes(entry.payment?.meta.id)).map((entry) => day(entry.payment.meta.timestamp)).sort()
    return [stamps[0], stamps.at(-1)]`)
  await app.at(`/money/operations?from=${from}&to=${to}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-row]') !== null`, 'the rows')
  const shown = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-tx-row]')].map((row) => row.dataset.txRow).filter((id) => ${JSON.stringify(ids)}.includes(id)).slice(0, 2)`,
  )
  expect(shown.length).toBe(2)
  for (const id of shown) await app.click(`[data-tx-row="${id}"] [data-tx-select]`)
  await app.waitFor(`return /2/.test(document.querySelector('[data-tx-bulk-count]')?.textContent ?? '')`, 'two picked')
  await app.click('[data-tx-bulk-chain]')
  await app.click(`[data-chain-pick-row="${CASH_OUT}"]`)
  await app.waitFor(`return document.querySelector('[data-tx-bulk]') === null`, 'the pick to clear')
  for (const id of shown) expect(await flowOf(app, id)).toBe(CASH_OUT)
})
