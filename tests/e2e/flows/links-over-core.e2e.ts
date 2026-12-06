// P4 leftovers: the bonuses' «Кэшбэк» opens the cashback income of the period, a move's wallet on «Куда делись › Себе»
// opens that wallet, and a coin of a DeFi position's «Состав» opens its asset screen.
import { test } from '../harness/app'

for (const width of [390, 1280] as const) {
  test(`cashback opens its operations at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/operations?view=bonuses', { width })
    await app.waitFor(`return document.querySelector('[data-cashback-link]') !== null`, 'the cashback figure is a link')
    await app.screenshot(`links-cashback-${width}`)
    await app.click('[data-cashback-link]')
    await app.waitFor(
      `const query = new URLSearchParams(location.search); return location.pathname === '/money/operations' && query.get('cat') === 'cashback' && query.get('kind') === 'topup'`,
      'the list narrowed to cashback',
    )
  })
}

test('a move names its wallet, which opens it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/where', { width: 1280 })
  const link = '[data-where-moved] a[data-entity^="store:"]'
  await app.waitFor(`return document.querySelector('${link}') !== null`, 'the wallet of a move is a link')
  await app.page.eval(`document.querySelector('[data-where-moved]').scrollIntoView(); return true`)
  await app.screenshot('links-where-moved')
  const id = String(await app.page.eval(`return document.querySelector('${link}').getAttribute('data-entity')`))
  await app.click(link)
  await app.waitFor(`return location.pathname === '/stores/${id.replace('store:', '')}'`, 'the wallet page')
})

test('a coin of a position opens its asset screen', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  await app.at(`/crypto/positions/${encodeURIComponent('uniswap-v3|ethereum|123456')}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-position-part="USDC"] a') !== null`, 'the coin is a link')
  await app.screenshot('links-position-parts')
  await app.click('[data-position-part="USDC"] a')
  await app.waitFor(`return location.pathname.startsWith('/crypto/asset/token')`, 'the asset screen')
  await app.waitFor(`return document.querySelector('[data-capital-asset]') !== null`, 'the asset screen shows')
})
