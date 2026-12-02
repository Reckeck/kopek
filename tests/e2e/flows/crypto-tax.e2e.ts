import { expect, test, type App } from '../harness/app'

// receipt-tax-cashback M5: the personal taxes list the year's crypto trades with the cost method, the per-asset total and
// the files; the «Налоги» report names the tax estimate on a line of its own. Rows are picked by content, not by position.
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

async function enableCrypto(app: App, method: 'fifo' | 'average_cost' = 'fifo') {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      personal: { deposits: false, crypto: true, deductions: false, foreign_accounts: false, crypto_rate: '13', crypto_method: '${method}' } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
}

for (const width of [1280, 390] as const) {
  test(`personal taxes list the crypto trades, per asset and the method at ${width} px`, async ({ app }) => {
    await enableCrypto(app)
    await app.at('/money/taxes/personal', { width })
    await app.waitFor(`return document.querySelector('[data-tax-crypto-rows]') !== null`, 'the trades table')
    const rows = await app.text('[data-tax-crypto-rows]')
    expect(rows).toContain('BTC')
    expect(rows).toContain('ETH')
    expect(await app.exists('[data-tax-crypto-row="sol"] [data-tax-crypto-unknown]')).toBe(true)
    expect(await app.text('[data-tax-crypto-asset="btc"]')).toMatch(/29\s500/)
    expect(await app.text('[data-tax-personal-method]')).toContain('FIFO')
    expect(await app.text('[data-tax-personal-unknown-hint]')).toContain('Добавьте покупку')
    expect(await app.exists('[data-tax-crypto-save="csv"]')).toBe(true)
    expect(await app.text('[data-tax-personal-crypto]')).toMatch(/19\s100/)
    const overflow = await app.page.eval(`return document.documentElement.scrollWidth > window.innerWidth`)
    expect(overflow).toBe(false)
    await app.screenshot(`crypto-tax-personal-${width}`)
  })
}

test('the «Налоги» report shows the crypto tax estimate apart from the sum paid', async ({ app }) => {
  await enableCrypto(app)
  await app.at('/transactions?view=taxes', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-taxes-crypto-estimate]') !== null`, 'the estimate line')
  const line = await app.text('[data-taxes-crypto-estimate]')
  expect(line).toContain('оценка')
  expect(line).toMatch(/2\s483/)
  await app.screenshot('crypto-tax-estimate-1280')
})

test('the cost method is chosen in the settings and the personal taxes follow it', async ({ app }) => {
  await enableCrypto(app)
  await app.at('/settings?section=taxes', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-tax-method-row]') !== null`, 'the method row')
  expect(await app.text('[data-settings-tax-method-row]')).toContain('FIFO')
  await app.screenshot('crypto-method-settings-1280')
  await app.click('[data-settings-tax-method-row]')
  await app.waitFor(`return document.querySelector('[data-settings-tax-method]') !== null`, 'the method choice')
  await app.screenshot('crypto-method-dialog-1280')
  await app.click('[data-tax-method="average_cost"]')
  await app.waitFor(
    `return document.querySelector('[data-tax-method="average_cost"]')?.getAttribute('data-state') === 'checked'`,
    'the average cost chosen',
  )
  expect(await app.exists('[data-settings-tax-average-warning]')).toBe(true)
  await app.at('/money/taxes/personal', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tax-crypto-rows]') !== null`, 'the trades table')
  await app.waitFor(
    `return /средняя стоимость/.test(document.querySelector('[data-tax-personal-method]')?.textContent ?? '')`,
    'the page names the average cost',
  )
  expect(await app.text('[data-tax-crypto-asset="btc"]')).toMatch(/17\s500/)
  await app.screenshot('crypto-method-page-1280')
  await app.at('/settings?section=taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-settings-tax-method-row]') !== null`, 'the method row')
  await app.screenshot('crypto-method-settings-390')
  await app.click('[data-settings-tax-method-row]')
  await app.waitFor(`return document.querySelector('[data-settings-tax-method]') !== null`, 'the method choice')
  await app.screenshot('crypto-method-dialog-390')
  await app.at('/money/taxes/personal', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-crypto-rows]') !== null`, 'the trades table')
  await app.screenshot('crypto-method-page-390')
})
