// T126 (spec redesign-b v3.5, ADR 07; boards «Taxes setup — *», «Tax rates and deadlines»): both blocks are off by
// default; the business switch opens the regime sheet, «Дальше» saves the regime and opens «Ставки и сроки» with the
// example warning, saving confirms the year; the personal switch turns on its four parts.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('off by default, the regime, the rates confirmed, the personal block', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=taxes', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-settings-tax-business-off]') !== null`,
    'the business block off',
  )
  await app.screenshot('t126-taxes-off-1280')

  await app.click('#settings-tax-business')
  await app.waitFor(`return document.querySelector('[data-settings-tax-regime-sheet]') !== null`, 'the regime sheet')
  await app.click('[data-tax-regime-next]')
  await app.waitFor(
    `return document.querySelector('[data-settings-tax-rates] [data-tax-example]') !== null`,
    'the rates with the warning',
  )
  const before = JSON.parse(
    await app.page.eval<string>(`${CALL} return JSON.stringify(await call('get_tax_settings', { year: null }))`),
  )
  expect(before).toMatchObject({ example: true, settings: { enabled: true, regime: 'usn_income' } })

  await app.click('#settings-tax-rates-form button[type="submit"]')
  await app.waitFor(`return document.querySelector('[data-settings-tax-rates]') === null`, 'the rates saved')
  const after = JSON.parse(
    await app.page.eval<string>(`${CALL} return JSON.stringify(await call('get_tax_settings', { year: null }))`),
  )
  expect(after.example).toBe(false)
  await app.waitFor(
    `return document.querySelector('[data-settings-tax-year] [data-tax-example]') === null`,
    'no example mark',
  )
  expect(await app.exists('[data-settings-tax-reserve]')).toBe(true)
  expect(await app.exists('[data-settings-tax-documents]')).toBe(true)

  // T127 «Мои реквизиты»: a wrong ИНН is shown under the field and not saved; a right one is.
  await app.clickText('[data-settings-tax-regime] button, [data-settings-tax-regime] a', 'Мои реквизиты')
  await app.waitFor(`return document.querySelector('[data-settings-tax-requisites]') !== null`, 'the requisites sheet')
  await app.type('#tax-requisites-name', 'ИП Орлов М. А.')
  await app.type('#tax-requisites-inn', '12345')
  await app.click('#settings-tax-requisites-form button[type="submit"]')
  await app.waitFor(
    `return /10 или 12 цифр/.test(document.querySelector('[data-settings-tax-requisites]').textContent)`,
    'the ИНН error',
  )
  await app.type('#tax-requisites-inn', '770512345678')
  await app.click('#settings-tax-requisites-form button[type="submit"]')
  await app.waitFor(`return document.querySelector('[data-settings-tax-requisites]') === null`, 'the requisites saved')
  const saved = JSON.parse(
    await app.page.eval<string>(`${CALL} return JSON.stringify(await call('get_tax_settings', { year: null }))`),
  )
  expect(saved.settings.requisites).toMatchObject({ name: 'ИП Орлов М. А.', inn: '770512345678' })

  await app.click('#settings-tax-personal')
  await app.waitFor(`return document.querySelector('[data-settings-tax-personal-row]') !== null`, 'the personal row')
  expect(await app.text('[data-settings-tax-personal-row]')).toMatch(/вклады, крипта, вычеты, зарубежные счета/)
  await app.screenshot('t126-taxes-usn-1280')
})

test('a phone opens «Налоги и отчётность» from «Учёт»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings', { width: 390 })
  await app.click('[data-settings-taxes-row]')
  await app.waitFor(`return document.querySelector('[data-settings-taxes]') !== null`, 'the taxes section')
  await app.screenshot('t126-taxes-390')
})
