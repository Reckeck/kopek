import { type App, expect, test, type Width } from '../harness/app'

// card-fx T13a: a card purchase of the crypto module in the operations list and in its card, and a purchase attached by hand.
const LIST = '/money/operations?view=crypto'
const MOVE = 'cev:2'

async function openList(app: App, width: Width) {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  await app.at(LIST, { width })
  await app.waitFor(`return document.querySelector('[data-crypto-op="card:mock-1"]') !== null`, 'the purchases')
}

const cardOf = (app: App, id: string) =>
  app.waitFor(`return document.querySelector('[data-crypto-op-card="${id}"]') !== null`, `the card of ${id}`)
const noCard = (app: App) =>
  app.waitFor(`return document.querySelector('[data-crypto-op-card]') === null`, 'the card to close')
const query = (app: App) =>
  app.page.eval<Record<string, string>>(
    `return document.querySelector('#app').__vue_app__.config.globalProperties.$route.query`,
  )
/** Picks a fiat in the form's currency button. */
async function pickCurrency(app: App, code: string) {
  await app.click('[data-crypto-purchase-form] button[data-money-currency]')
  await app.waitFor(`return document.querySelectorAll('[role="option"]').length > 0`, 'the currencies')
  await app.clickText('[role="option"]', `\\b${code}\\b`)
}

for (const width of [1280, 390] as const) {
  test(`${width}: a purchase opens from the list with what it cost, Back closes it`, async ({ app }) => {
    await openList(app, width)
    const row = '[data-crypto-op="card:mock-1"]'
    expect(await app.text(row)).toContain('Invented Cafe')
    expect(await app.text(row)).not.toContain('Отправлено')
    expect(await app.text(`${row} [data-list-row-subtitle]`)).toBe(
      width === 390 ? 'Доставка еды · Bybit' : 'Доставка еды · Invented City · Bybit',
    )
    expect(await app.exists(`${row} [data-crypto-op-guess]`)).toBe(true)
    expect(await app.text(`${row} [data-crypto-op-price]`)).toMatch(/1\s?200/)
    // A computer says the state beside the shop; a phone opens the line with it, and the row keeps its height.
    const stateOf = (id: string) =>
      app.text(`[data-crypto-op="${id}"] ${width === 390 ? '[data-list-row-subtitle]' : '[data-crypto-op-badge]'}`)
    expect(await stateOf('card:mock-3')).toMatch(width === 390 ? /^В обработке · / : /^в обработке$/)
    expect(await stateOf('card-refund:mock-2')).toMatch(width === 390 ? /^Возврат · / : /^возврат$/)
    const heights = await app.page.eval<number[]>(
      `return ['card:mock-2', 'card:mock-3', 'card:mock-4', 'card-refund:mock-2'].map((id) => document.querySelector('[data-crypto-op="' + id + '"]')).map((item) => item.getBoundingClientRect().height)`,
    )
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
    expect(await app.exists('[data-crypto-op="card:mock-3"] [data-crypto-op-guess]')).toBe(false)

    await app.click(row)
    await cardOf(app, 'card:mock-1')
    expect((await query(app)).op).toBe('card:mock-1')
    expect(await app.exists('[data-crypto-op-panel]')).toBe(width === 1280)
    expect(await app.text('[data-crypto-op-amount]')).toMatch(/1\s?200/)
    expect(await app.text('[data-crypto-op-coins]')).toMatch(/20\s?USDT \+ 16,5\s?USDC/)
    expect(await app.text('[data-crypto-op-place]')).toBe('Invented City, Таиланд')
    expect(await app.text('[data-crypto-op-category]')).toBe('Доставка еды')
    expect(await app.text('[data-crypto-op-guessed]')).toBe('подобрана автоматически')
    expect(await app.text('[data-crypto-op-points]')).toBe('36')
    expect(await app.text('[data-cost-charged]')).toContain('36,50')
    expect(await app.text('[data-cost-split]')).toMatch(/комиссия .+ курс /)
    expect(await app.exists('[data-cost-total]')).toBe(true)
    expect(await app.exists('[data-cost-fix]')).toBe(false)
    expect(await app.exists('[data-crypto-op-action="purchase-drop"]')).toBe(false)

    await app.page.eval(`history.back(); return true`)
    await noCard(app)
    expect(await query(app)).toEqual({ view: 'crypto' })
  })

  test(`${width}: a refund has no cost block, an operation without a purchase keeps everything it had`, async ({
    app,
  }) => {
    await openList(app, width)
    await app.at(`${LIST}&op=card-refund:mock-2`, { width })
    await cardOf(app, 'card-refund:mock-2')
    expect(await app.text('[data-crypto-op-coins]')).toContain('вернулось')
    expect(await app.exists('[data-crypto-op-cost]')).toBe(false)
    expect(await app.exists('[data-crypto-op-refund-note]')).toBe(true)

    await app.at(`${LIST}&op=cev:5`, { width })
    await cardOf(app, 'cev:5')
    const details = await app.text('[data-crypto-op-details]')
    for (const part of ['Обмен в сети', '0xmain', '0xrouter', '0,004', 'uniswap']) expect(details).toContain(part)
    expect(await app.exists('[data-crypto-op-actions]')).toBe(false)
  })

  test(`${width}: attach a purchase, remove it, undo`, async ({ app }) => {
    await openList(app, width)
    await app.at(`${LIST}&op=${MOVE}`, { width })
    await cardOf(app, MOVE)
    expect(await app.exists('[data-crypto-op-purchase]')).toBe(false)
    await app.click('[data-crypto-op-action="purchase-edit"]')
    await app.waitFor(`return document.querySelector('[data-crypto-purchase-form]') !== null`, 'the form')

    // A missing price, then a missing currency, are said under the field and nothing is saved.
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(
      `return /Заполните это поле/.test(document.querySelector('[data-crypto-purchase-form]').textContent)`,
      'the price error',
    )
    await app.type('#crypto-purchase-price', '4600')
    await app.waitFor(
      `return /Выберите валюту/.test(document.querySelector('[data-crypto-purchase-form]').textContent)`,
      'the currency error',
    )
    await pickCurrency(app, 'THB')
    await app.type('#crypto-purchase-shop', 'Invented Stall')
    await app.clickText('[data-crypto-purchase-form] button', '^Продукты$')
    await app.click('[data-form-dialog-submit]')

    await app.waitFor(
      `return document.querySelector('[data-crypto-op-cost] [data-cost-total]') !== null`,
      'the purchase on the card',
    )
    await app.waitFor(`return document.querySelector('[data-crypto-purchase-form]') === null`, 'the form to close')
    expect(await app.text('[data-crypto-op-shop]')).toBe('Invented Stall')
    expect(await app.text('[data-crypto-op-category]')).toBe('Продукты')
    expect(await app.exists('[data-crypto-op-guessed]')).toBe(false)
    await app.waitFor(
      `return document.querySelector('[data-crypto-op="${MOVE}"]').textContent.includes('Invented Stall')`,
      'the purchase in the list',
    )

    await app.click('[data-crypto-op-action="purchase-drop"]')
    await app.waitFor(`return document.querySelector('[data-crypto-op-purchase]') === null`, 'the purchase to go')
    expect(await app.text(`[data-crypto-op="${MOVE}"]`)).toContain('Отправлено ETH')
    await app.clickText('[data-sonner-toast] button', 'Отменить')
    await app.waitFor(`return document.querySelector('[data-crypto-op-shop]') !== null`, 'the purchase back')
    expect(await app.text('[data-crypto-op-shop]')).toBe('Invented Stall')

    // Leave the shared mock as it was.
    await app.click('[data-crypto-op-action="purchase-drop"]')
    await app.waitFor(`return document.querySelector('[data-crypto-op-purchase]') === null`, 'the purchase to go again')
    await app.page.eval(
      `const { call } = await import('/src/shared/api/ipc.ts')
       await call('crypto_set_override', { input: { event_id: '${MOVE}', clear: ['categories'], same_contract: false, remove_contract_rule: false } })
       return true`,
    )
  })
}

test('1280: the row menu has the purchase actions of the card; a category alone is corrected and undone', async ({
  app,
}) => {
  await openList(app, 1280)
  const menuOf = async (id: string) => {
    await app.page.eval(
      `const row = document.querySelector('[data-crypto-op="${id}"]'); row.scrollIntoView({ block: 'center' })
       const box = row.getBoundingClientRect()
       row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.x + 40, clientY: box.y + 10 })); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the menu')
  }
  await menuOf(MOVE)
  expect(await app.text('[data-context-menu]')).toContain('Прикрепить покупку')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-context-menu]') === null`, 'the menu to close')
  await menuOf('card:mock-1')
  await app.clickText('[data-context-menu] [role="menuitem"]', 'Изменить покупку')
  await app.waitFor(`return document.querySelector('[data-crypto-purchase-form]') !== null`, 'the form')
  expect(await app.value('#crypto-purchase-shop')).toBe('Invented Cafe')
  expect(await app.text('[data-crypto-purchase-form]')).toContain('Подобрана автоматически')
  await app.clickText('[data-crypto-purchase-form] button', '^Продукты$')
  await app.click('[data-form-dialog-submit]')
  const subtitle = `document.querySelector('[data-crypto-op="card:mock-1"] [data-list-row-subtitle]').textContent`
  await app.waitFor(`return ${subtitle}.includes('Продукты')`, 'the new category in the list')
  expect(await app.exists('[data-crypto-op="card:mock-1"] [data-crypto-op-guess]')).toBe(false)
  await app.clickText('[data-sonner-toast] button', 'Отменить')
  await app.waitFor(`return ${subtitle}.includes('Доставка еды')`, 'the guess back')
})
