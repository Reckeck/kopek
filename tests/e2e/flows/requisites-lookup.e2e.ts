// T150 (ADR 08 §7): «Заполнить по ИНН» fills a new company from EGRUL only on the press and saves nothing by itself;
// with no network the line says so. The mock plays the registry (no live network in tests).
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('fill a company by its INN, offline says so', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/contacts?view=contacts', { width: 390 })
  await app.click('[data-contacts-new]')
  await app.click('[data-contact-kind] [value="company"]')
  await app.type('[data-contact-field="tax_id"]', '0000000000')
  await app.click('[data-requisites-lookup-run="egrul"]')
  await app.waitFor(
    `return document.querySelector('[data-requisites-lookup-error]')?.textContent.includes('Нет сети')`,
    'no network is said',
  )
  await app.page.eval(
    `const input = document.querySelector('[data-contact-field="tax_id"]'); input.select(); return true`,
  )
  await app.type('[data-contact-field="tax_id"]', '7707083893')
  await app.click('[data-requisites-lookup-run="egrul"]')
  await app.waitFor(`return Boolean(document.querySelector('[data-requisites-lookup-filled]'))`, 'filled from EGRUL')
  const form = await app.page.eval<string[]>(`return [
    document.querySelector('[data-contact-name]').value,
    document.querySelector('[data-contact-field="kpp"]')?.value ?? '',
  ]`)
  expect(form).toEqual(['ПАО СБЕРБАНК', '773601001'])
  const saved = await app.page.eval<number>(
    `${CALL} return (await call('list_contacts')).filter((contact) => contact.name === 'ПАО СБЕРБАНК').length`,
  )
  expect(saved).toBe(0)
  await app.screenshot('t150-lookup-390')
})
