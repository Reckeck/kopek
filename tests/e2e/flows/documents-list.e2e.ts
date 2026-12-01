// T144 (boards «Документы: счёт, акт, договор»): the list shows the boards' invoices with their state, «Просрочены»
// filters by the term, and «Сформировать акт» on the paid 2026-014 makes a draft act once.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('documents list, overdue filter and «Сформировать акт»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/documents', { width: 390 })
  await app.waitFor(`return Boolean(document.querySelector('[data-document-row="mock-doc-0015"]'))`, 'the EU invoice')
  const paid = await app.page.eval<string>(
    `return document.querySelector('[data-document-row="mock-doc-014"]')?.getAttribute('data-document-status') ?? ''`,
  )
  expect(paid).toBe('paid')
  await app.screenshot('t144-documents-390')

  await app.click('[data-documents-filter="overdue"]')
  await app.waitFor(`return !document.querySelector('[data-document-row="mock-doc-014"]')`, 'the paid one filtered out')
  await app.click('[data-documents-filter="all"]')

  await app.click('[data-document-row="mock-doc-014"] [data-document-act]')
  await app.waitFor(
    `${CALL} return (await call('list_documents')).some((doc) => doc.kind === 'act' && doc.invoice_id === 'mock-doc-014')`,
    'the act',
  )
  await app.waitFor(
    `return !document.querySelector('[data-document-row="mock-doc-014"] [data-document-act]')`,
    'offered once',
  )
})

test('a company page leads to its documents only', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/contacts/mock-contact-muller', { width: 390 })
  await app.waitFor(`return Boolean(document.querySelector('[data-contact-documents] a'))`, 'the documents row')
  await app.click('[data-contact-documents] a')
  await app.waitFor(
    `return location.pathname === '/documents' && document.querySelectorAll('[data-document-row]').length === 1`,
    'only Müller’s invoice',
  )
})
