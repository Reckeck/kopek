import { type App, expect, test } from '../harness/app'

const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`
const risk = (code: string) => `[data-crypto-risk="${code}"]`

/**
 * «Риски» of the crypto module (spec crypto-risks): the block on the DeFi positions screen shows the findings worst
 * first with one action each, «Понятно» hides only what the rules allow and «Показать скрытые» brings it back, the
 * list lists what each check could look at, the module's own gate hides it, and Capital's «Требует внимания» counts
 * the risks in one row. Screenshots go to `.cache/e2e/crypto-risks-*.png`.
 */
async function openRisks(app: App, width: 1280 | 390 | 360) {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/crypto/positions', { width })
  await app.waitFor(`return document.querySelector('[data-crypto-risks-list]') !== null`, 'the risk list')
}

test('the block lists the findings worst first, each with its action', async ({ app }) => {
  await openRisks(app, 1280)
  const order = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-crypto-risk]')].map((row) => row.dataset.riskSeverity).join(',')`,
  )
  expect(order).toBe('danger,warning,warning,warning,info')
  expect(await app.text(risk('aave_health'))).toContain('health factor 1.04')
  expect(await app.text(risk('address_poisoning'))).toContain('0xaaaa…1111')
  expect(await app.text(risk('stable_depeg'))).toContain('USDC')
  expect(await app.text(risk('spam_tokens'))).toContain('3 unknown tokens')
  expect(await app.exists(`${risk('aave_health')} [data-crypto-risk-dismiss]`)).toBe(false)
  expect(await app.exists(`${risk('address_poisoning')} [data-crypto-risk-dismiss]`)).toBe(false)
  expect(await app.exists(`${risk('stable_depeg')} [data-crypto-risk-dismiss]`)).toBe(false)
  expect(await app.exists(`${risk('concentration')} [data-crypto-risk-dismiss]`)).toBe(true)
  await app.waitFor(fits, 'no sideways scroll at 1280')
  await app.screenshot('crypto-risks-1280-list')
})

test('«Understood» hides a warning and an info, never a danger; «Show hidden» brings them back', async ({ app }) => {
  await openRisks(app, 1280)
  await app.click(`${risk('concentration')} [data-crypto-risk-dismiss]`)
  await app.waitFor(`return document.querySelector('[data-crypto-risk="concentration"]') === null`, 'the warning gone')
  await app.click(`${risk('spam_tokens')} [data-crypto-risk-dismiss]`)
  await app.waitFor(`return document.querySelector('[data-crypto-risk="spam_tokens"]') === null`, 'the info gone')
  expect(await app.exists(risk('aave_health'))).toBe(true)
  expect(await app.text('[data-crypto-risks-hidden]')).toContain('2 hidden')
  await app.screenshot('crypto-risks-1280-dismissed')
  await app.click('[data-crypto-risks-restore]')
  await app.waitFor(`return document.querySelector('[data-crypto-risk="concentration"]') !== null`, 'the warning back')
  await app.waitFor(`return document.querySelector('[data-crypto-risks-hidden]') === null`, 'the hidden line gone')
})

test('the checks list says which check has not looked on this device', async ({ app }) => {
  await openRisks(app, 1280)
  await app.click('[data-crypto-risks-checks] button')
  await app.waitFor(`return document.querySelector('[data-crypto-risk-check]') !== null`, 'the checks')
  expect(await app.text('[data-crypto-risk-check="lp_out_of_range"]')).toContain('not checked on this device yet')
  expect(await app.text('[data-crypto-risk-check="aave_health"]')).toContain('checked')
  await app.screenshot('crypto-risks-1280-checks')
})

test('the actions lead to the position, the asset and the operation', async ({ app }) => {
  await openRisks(app, 1280)
  await app.click(`${risk('aave_health')} [data-crypto-risk-action]`)
  await app.waitFor(`return location.pathname.startsWith('/crypto/positions/')`, 'the position screen')
  await app.at('/crypto/positions')
  await app.waitFor(`return document.querySelector('[data-crypto-risks-list]') !== null`, 'the risk list')
  await app.click(`${risk('stable_depeg')} [data-crypto-risk-action]`)
  await app.waitFor(`return location.pathname.startsWith('/crypto/asset/')`, 'the asset screen')
  await app.at('/crypto/positions')
  await app.waitFor(`return document.querySelector('[data-crypto-risks-list]') !== null`, 'the risk list')
  await app.click(`${risk('address_poisoning')} [data-crypto-risk-action]`)
  await app.waitFor(`return location.search.includes('op=cev-poison-1')`, 'the operation card')
})

for (const width of [390, 360] as const) {
  test(`the block fits the phone (${width})`, async ({ app }) => {
    await openRisks(app, width)
    await app.waitFor(fits, `no sideways scroll at ${width}`)
    await app.screenshot(`crypto-risks-${width}-list`)
    await app.click('[data-crypto-risks-checks] button')
    await app.waitFor(`return document.querySelector('[data-crypto-risk-check]') !== null`, 'the checks')
    await app.waitFor(fits, `no sideways scroll with the checks open at ${width}`)
    await app.screenshot(`crypto-risks-${width}-checks`)
  })
}

test('the texts exist in Russian', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  await app.at('/crypto/positions', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-crypto-risks-list]') !== null`, 'the risk list')
  expect(await app.text(risk('aave_health'))).toContain('коэффициент здоровья 1.04')
  expect(await app.exists(`${risk('concentration')} [data-crypto-risk-dismiss]`)).toBe(true)
  await app.screenshot('crypto-risks-1280-ru')
})

test('Capital counts the risks in one row of «Needs attention»', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/capital', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-attention="cryptoRisks"]') !== null`, 'the risks row')
  expect(await app.text('[data-attention="cryptoRisks"]')).toContain('1 of them to act on now')
  await app.click('[data-attention="cryptoRisks"] [data-attention-open]')
  await app.waitFor(`return location.pathname === '/crypto/positions'`, 'the positions screen')
  await app.screenshot('crypto-risks-1280-capital')
})

test('without the module there is no block and no row', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(false)
  await app.at('/capital', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-capital-page], main') !== null`, 'Capital')
  expect(await app.exists('[data-attention="cryptoRisks"]')).toBe(false)
  await app.page.eval(
    `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/crypto/positions'); return true`,
  )
  await app.waitFor(`return location.pathname === '/crypto/module'`, 'the explain screen instead of the positions')
  expect(await app.exists('[data-crypto-risks]')).toBe(false)
})
