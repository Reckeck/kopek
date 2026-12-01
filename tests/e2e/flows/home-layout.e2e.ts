// Spec redesign A, 04 Home «Настроить»: hide «Недавние операции», move «Счета» up, reload — the layout is kept;
// «Сбросить» brings the drawn one back.
import { inject } from 'vitest'

import { expect, test, type App } from '../harness/app'

const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** An account, so Home shows its blocks and not the first steps. */
async function withAccount(app: App) {
  await app.page.eval(`const { call } = await import('/src/shared/api/ipc.ts');
    await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'Home layout card', opening: { asset: ${RUB}, amount: '1' } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
}

const blocks = (app: App) =>
  app.page.eval<string>(
    `return JSON.stringify([...document.querySelectorAll('[data-home="desktop"] [data-home-block]')].map((node) => node.dataset.homeBlock))`,
  )

const blockOrder = async (app: App): Promise<string[]> => JSON.parse(await blocks(app))

async function openHome(app: App) {
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-home="desktop"] [data-home-block="recent"], [data-home="desktop"] [data-home-block="accounts"]') !== null`,
    'Home blocks',
  )
}

const forget = (app: App) => app.page.eval(`localStorage.removeItem('home.layout'); return true`)

test('Home «Настроить»: hide recent, move accounts up, kept after a reload, reset restores', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await forget(app)
  await withAccount(app)
  await openHome(app)
  const drawn = await blockOrder(app)
  expect(drawn).toEqual(['figures', 'todo', 'upcoming', 'accounts', 'recent', 'where', 'forecast'])

  await app.click('[data-home-customize]')
  await app.waitFor(`return document.querySelector('[data-home-layout]') !== null`, 'the customize sheet')
  await app.click('[data-home-layout-block="recent"] [role="switch"]')
  await app.click('[data-home-layout-block="accounts"] [data-home-layout-up]')
  await app.click('[data-home-layout-block="accounts"] [data-home-layout-up]')
  // Over «Налоги» too (T135): an entrepreneur's block, drawn empty here but in the order.
  await app.click('[data-home-layout-block="accounts"] [data-home-layout-up]')
  await app.click('[data-home-layout-done]')
  const arranged = ['figures', 'accounts', 'todo', 'upcoming', 'where', 'forecast']
  await app.waitFor(
    `return (${JSON.stringify(arranged)}).join() === [...document.querySelectorAll('[data-home="desktop"] [data-home-block]')].map((node) => node.dataset.homeBlock).join()`,
    'the arranged Home',
  )

  await app.page.goto(inject('e2e').url)
  await app.unlock({ locale: 'ru' })
  await withAccount(app)
  await openHome(app)
  expect(await blockOrder(app)).toEqual(arranged)

  await app.click('[data-home-customize]')
  await app.click('[data-home-layout-reset]')
  await app.click('[data-home-layout-done]')
  await app.waitFor(
    `return document.querySelector('[data-home="desktop"] [data-home-block="recent"]') !== null`,
    'recent back',
  )
  expect(await blockOrder(app)).toEqual(drawn)
  expect(await app.page.eval<string | null>(`return localStorage.getItem('home.layout')`)).toBeNull()
  await forget(app)
})
