// Q10 (board 383287 «Оповещение о цене BTC»): the price alert dialog — opened from the asset page it is titled by the
// coin, the level is in the base currency, a new alert says «Создать»; edited and deleted in Automations › Alerts.
import { expect, test, type App } from '../harness/app'

const SHOTS = process.env.Q10_SHOTS ?? ''
const ALERTS = `const { call } = await import('/src/shared/api/ipc.ts'); return JSON.stringify(await call('list_price_alerts'))`
const alerts = async (app: App) =>
  JSON.parse(await app.page.eval<string>(ALERTS)) as {
    id: string
    price: string
    condition: string
    repeats: boolean
  }[]

async function openFromAsset(app: App, width: 1280 | 390) {
  await app.at('/crypto/asset/coin:bitcoin', { width })
  await app.click('[data-asset-alert-add]')
  await app.waitFor(`return document.querySelector('[role=dialog] h2')?.textContent.includes('BTC')`, 'the BTC title')
}

test('price alert: the dialog as on the board, at 1280 and 390', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  for (const width of [1280, 390] as const) {
    await openFromAsset(app, width)
    expect(await app.text('[data-alert-save]')).toBe('Создать')
    expect(await app.exists('[data-alert-keys]')).toBe(width === 1280)
    await app.type('#alert-price', '9000000')
    await app.waitFor(
      `return document.querySelector('[data-alert-now]')?.textContent.includes('до цели')`,
      'today and the distance',
    )
    if (SHOTS) await app.screenshot(`${SHOTS}-${width}`)
    await app.clickText('[role=dialog] button', '^Закрыть$')
    await app.waitFor(`return document.querySelector('[data-price-alert]') === null`, 'the dialog closed')
  }
})

test('price alert: create from the asset page, edit, delete', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  const before = (await alerts(app)).length
  await openFromAsset(app, 1280)
  await app.type('#alert-price', '120000')
  await app.clickText('[data-alert-repeat] button', '^Каждый раз$')
  await app.click('[data-alert-save]')
  await app.waitFor(`return document.querySelector('[data-price-alert]') === null`, 'the dialog closed after create')
  const created = (await alerts(app)).find((alert) => alert.price === '120000')
  expect(created).toMatchObject({ condition: 'above', repeats: true })
  expect((await alerts(app)).length).toBe(before + 1)

  await app.at('/notifications?view=alerts', { width: 1280 })
  await app.click(`[data-alert="${created?.id}"] button[aria-label="Изменить алерт"]`)
  await app.waitFor(`return document.querySelector('[data-price-alert]') !== null`, 'the edit dialog')
  expect(await app.text('[data-alert-save]')).toBe('Сохранить')
  await app.click('[data-alert-condition-item="below"]')
  await app.type('#alert-price', '80000')
  await app.click('[data-alert-save]')
  await app.waitFor(`return document.querySelector('[data-price-alert]') === null`, 'the dialog closed after edit')
  expect((await alerts(app)).find((alert) => alert.id === created?.id)).toMatchObject({
    price: '80000',
    condition: 'below',
  })

  await app.click(`[data-alert="${created?.id}"] [data-slot="confirm-button"]`)
  await app.click('[data-confirm-action]')
  await app.waitFor(`return document.querySelector('[data-alert="${created?.id}"]') === null`, 'the alert gone')
  expect((await alerts(app)).length).toBe(before)
})
