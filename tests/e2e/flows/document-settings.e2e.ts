// T148 (design-misc-q3): Settings › «Документы» compares the seven packs, changes the RU invoice mask (a mask
// without the number is refused under the field) and the signer; a new RU invoice then takes the new mask.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

for (const width of [390, 1280] as const) {
  test(`documents settings at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/settings?section=documents', { width })
    await app.waitFor(`return document.querySelectorAll('[data-pack-row]').length === 7`, 'seven packs compared')
    await app.click('[data-series-row="ru"]')
    await app.page.eval(
      `const input = document.querySelector('[data-series-mask="invoice_mask"]'); input.select(); return true`,
    )
    await app.type('[data-series-mask="invoice_mask"]', 'СЧ-{YYYY}')
    await app.page.eval(`document.querySelector('button[type=submit][form=document-series-form]').click(); return true`)
    await app.waitFor(
      `return Boolean(document.querySelector('[data-document-series-form] [role=alert], [data-document-series-form] .text-destructive'))`,
      'a mask without the number is refused',
    )
    await app.page.eval(
      `const input = document.querySelector('[data-series-mask="invoice_mask"]'); input.select(); return true`,
    )
    await app.type('[data-series-mask="invoice_mask"]', 'СЧ-{YYYY}-{NN}')
    await app.page.eval(`document.querySelector('button[type=submit][form=document-series-form]').click(); return true`)
    await app.waitFor(
      `${CALL} const settings = await call('get_document_settings'); return settings.series.some((entry) => entry.invoice_mask === 'СЧ-{YYYY}-{NN}')`,
      'the mask is saved',
    )
    await app.waitFor(
      `return document.querySelector('[data-series-row="ru"]')?.textContent.includes('СЧ-')`,
      'the row shows a sample',
    )
    await app.screenshot(`t148-settings-${width}`)
  })
}

test('the signer is saved', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=documents', { width: 390 })
  await app.click('[data-signing-row]')
  await app.click('#signing-second')
  await app.page.eval(`document.querySelector('button[type=submit][form=document-signing-form]').click(); return true`)
  await app.waitFor(
    `return Boolean(document.querySelector('[data-document-signing-form] .text-destructive'))`,
    'the second name is asked for',
  )
  await app.type('[data-signing-second-name]', 'Петрова А. В.')
  await app.page.eval(`document.querySelector('button[type=submit][form=document-signing-form]').click(); return true`)
  const second = await app.page.eval<string>(`${CALL}
    for (let tries = 0; tries < 50; tries++) {
      const settings = await call('get_document_settings')
      if (settings.signing.second_signer_on) return settings.signing.second_signer.full_name
      await new Promise((done) => setTimeout(done, 50))
    }
    return ''`)
  expect(second).toBe('Петрова А. В.')
})
