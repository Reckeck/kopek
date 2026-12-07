// Board 374518 «Экспорт»: «Отчёт для печати» saves the list's filter as a PDF (owner 07.12: «нельзя экспортировать
// в pdf»). The browser has no save dialog: the mock answers with a path and keeps what it was asked with.
import { expect, test } from '../harness/app'

test('the export sheet saves the printable report by the list’s filter', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/operations?from=2026-11-01&to=2026-11-30', { width: 1280 })
  await app.click('[data-tx-export]')
  await app.waitFor(`return Boolean(document.querySelector('#tx-export-pdf'))`, 'the sheet')
  expect(await app.page.eval<boolean>(`return document.querySelector('#tx-export-pdf').disabled`)).toBe(false)
  expect(await app.text('label[for="tx-export-pdf"]')).toContain('Отчёт для печати')
  await app.click('#tx-export-pdf')
  await app.waitFor(
    `return document.querySelector('#tx-export-pdf')?.getAttribute('data-state') === 'checked'`,
    'the pdf picked',
  )
  await app.screenshot('export-pdf-1280')
  await app.click('[data-export-save]')
  await app.waitFor(`return document.querySelector('[data-export-intro]') === null`, 'the sheet closes')
  const sent = await app.page.eval<{ filter: TxFilter; locale: string; category_names: Record<string, string> }[]>(
    `const { pdfExports } = await import('/src/shared/api/mock/commands-dev.ts'); return pdfExports`,
  )
  expect(sent).toHaveLength(1)
  expect(sent[0].filter.from).toBe('2026-11-01')
  expect(sent[0].filter.to).toBe('2026-11-30')
  expect(sent[0].locale).toBe('ru')
  expect(sent[0].category_names.groceries).toBe('Продукты')
})
