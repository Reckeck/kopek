// T111 (boards Home — did money arrive, Home — transit overdue; BQ7): an open planned or in-transit item whose window
// has opened waits in «Нужно сделать»; «Записать» books it, «Сдвинуть» moves its window a week, «Пропустить» cancels it.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A refund to a card that was due a week ago, and the card's id. */
async function overdue(app: App, tag: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const card = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: '${tag} card', opening: { asset: ${RUB}, amount: '1' } } })
    const day = (offset) => { const at = new Date(Date.now() + offset * 86400000); return at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0') }
    const item = await call('create_expected', { input: { kind: 'refund', to_store_id: card.id, asset: ${RUB}, amount: '12990',
      earliest: day(-10), latest: day(-7), note: '${tag} refund' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return item.id`)
}

const stateOf = async (app: App, id: string) =>
  app.page.eval<string>(
    `${CALL} const all = await call('list_expected'); const item = all.find((entry) => entry.id === '${id}'); return item.state + '|' + item.latest`,
  )

async function press(app: App, tag: string, button: string) {
  await app.at('/', { width: 390 })
  const find = `[...document.querySelectorAll('[data-home-expected]')].find((node) => node.textContent.includes('${tag} refund'))`
  await app.waitFor(
    `document.querySelector('[data-home-todo-more]')?.click(); return Boolean(${find})`,
    `the «${tag}» to-do`,
  )
  await app.page.eval(`${find}.querySelector('[${button}]').click(); return true`)
}

test('«Записать» books an overdue refund', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await overdue(app, 'T111a')
  await press(app, 'T111a', 'data-home-expected-settle')
  await app.waitFor(
    `${CALL} const all = await call('list_expected'); return all.find((entry) => entry.id === '${id}').state === 'arrived'`,
    'arrived',
  )
})

test('«Сдвинуть» moves the window a week, «Пропустить» cancels', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await overdue(app, 'T111b')
  const before = (await stateOf(app, id)).split('|')[1]
  await press(app, 'T111b', 'data-home-expected-shift')
  await app.waitFor(
    `${CALL} const all = await call('list_expected'); return all.find((entry) => entry.id === '${id}').latest !== '${before}'`,
    'moved',
  )
  await app.screenshot('t111-home-390')
  const later = await overdue(app, 'T111c')
  await press(app, 'T111c', 'data-home-expected-skip')
  await app.waitFor(
    `${CALL} const all = await call('list_expected'); return all.find((entry) => entry.id === '${later}').state === 'cancelled'`,
    'cancelled',
  )
  expect((await stateOf(app, id)).startsWith('planned')).toBe(true)
})
