import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`

const centre = (selector: string) =>
  `const box = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null`

// Owner, 29.11: a sum in a link (a «Капитал» account row) opens its page on a click, so a hover shows its
// currencies — the sum card itself; the pointer can move into it and press «Все курсы».
test('a hover on a sum in a link shows its card, which stays under the pointer and opens the rates', async ({
  app,
}) => {
  await app.unlock()
  await app.at('/capital', { width: 1280 })
  const sum = '[data-store-row] [data-money-convertible]'
  await app.waitFor(`return document.querySelector(${JSON.stringify(sum)}) !== null`, 'a sum in an account row')
  // Other flows add accounts to the shared demo vault: the row may start below the fold.
  await app.page.eval(`document.querySelector(${JSON.stringify(sum)}).scrollIntoView({ block: 'center' }); return true`)
  await app.page.eval(`await new Promise((done) => setTimeout(done, 300)); return true`)
  const from = await app.page.eval<{ x: number; y: number }>(centre(sum))
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y })
  await app.waitFor(`return document.querySelector('[data-money-hover-card]') !== null`, 'the card on hover')
  expect(await app.exists('[data-money-hover-card] [data-money-card-rates]')).toBe(true)
  // Into the card straight up from the sum, as a hand moves (a diagonal crosses other sums, and the card follows them).
  const card = await app.page.eval<{ x: number; bottom: number }>(
    `const box = document.querySelector('[data-money-hover-card]').getBoundingClientRect(); return { x: box.left + box.width / 2, bottom: box.bottom }`,
  )
  const inside = { x: Math.min(Math.max(from.x, card.x - 100), card.x + 100), y: card.bottom - 12 }
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: (from.y + card.bottom) / 2 })
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: inside.x, y: inside.y })
  await app.page.eval(`await new Promise((done) => setTimeout(done, 400)); return true`)
  expect(await app.exists('[data-money-hover-card]')).toBe(true)
  await app.click('[data-money-hover-card] [data-money-card-rates]')
  await app.waitFor(`${ROUTE}.name === 'settings'`, 'the rates in Settings')
  expect(await app.exists('[data-money-hover-card]')).toBe(false)
})

// Owner, 29.11: «в операциях не всплывает валюта». In the list a sum is its own target (a click pins its card);
// in a row drawn as a stretched link (Home «Последние операции») the link lies over the sum and the hover finds
// the sum under the pointer, the click stays the row's.
for (const where of [
  { route: '/money/operations', sum: '[data-tx-row] [data-money-convertible]' },
  { route: '/', sum: '[data-home-card="recent"] [data-money-convertible]' },
]) {
  test(`a hover on an operation's sum at ${where.route} shows its card`, async ({ app }) => {
    await app.unlock()
    await app.at(where.route, { width: 1280 })
    await app.waitFor(`return document.querySelector(${JSON.stringify(where.sum)}) !== null`, 'a sum of an operation')
    await app.page.eval(
      `document.querySelector(${JSON.stringify(where.sum)}).scrollIntoView({ block: 'center' }); await new Promise((done) => setTimeout(done, 300)); return true`,
    )
    const point = await app.page.eval<{ x: number; y: number }>(centre(where.sum))
    await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x - 30, y: point.y })
    await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
    await app.waitFor(`return document.querySelector('[data-money-hover-card]') !== null`, 'the card on hover')
    await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x - 400, y: point.y })
    await app.waitFor(
      `return document.querySelector('[data-money-hover-card]') === null`,
      'the card gone with the pointer',
    )
  })
}
