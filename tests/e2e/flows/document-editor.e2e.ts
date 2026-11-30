// T145 (boards «Invoice editor», «Invoice — preview», «Share sheet»): a new invoice to ООО «Ромашка» opens as a draft,
// takes a line, is issued with the next number of the shared invoice counter and saves its PDF.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('new invoice: draft, line, issue and PDF', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const doc = await call('create_document', { input: { kind: 'invoice', contact_id: 'mock-contact-romashka', date: '2026-12-01',
      due_at: '2026-12-15', currency: 'rub', language: 'ru', lines: [], template: { id: '', version: 0 }, note: '' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return doc.id`)
  await app.at(`/documents/${id}`, { width: 390 })
  await app.waitFor(`return Boolean(document.querySelector('[data-document-draft]'))`, 'the draft editor')
  await app.click('[data-document-issue]')
  await app.waitFor(`return Boolean(document.querySelector('[data-document-error]'))`, 'a line is asked for')

  await app.type('[data-document-line="0"] [data-document-line-title]', 'Поддержка сайта')
  await app.type('[data-document-line="0"] [data-document-line-price]', '15000')
  await app.screenshot('t145-draft-390')
  await app.click('[data-document-issue]')
  await app.waitFor(
    `${CALL} const doc = (await call('list_documents')).find((entry) => entry.id === '${id}'); return doc?.state === 'issued'`,
    'issued',
  )
  const number = await app.page.eval<string>(
    `${CALL} return (await call('list_documents')).find((entry) => entry.id === '${id}').issue.number`,
  )
  // The invoice counter is shared by the series (v36-q1): INV-2026-0015 took 15.
  expect(number).toBe('2026-016')
  const total = await app.page.eval<string>(
    `${CALL} return (await call('list_documents')).find((entry) => entry.id === '${id}').lines[0].price`,
  )
  expect(Number(total)).toBe(15000)
  await app.waitFor(`return Boolean(document.querySelector('[data-document-sheet]'))`, 'the sheet')

  await app.click('[data-document-share-open]')
  await app.click('#document-facsimile')
  await app.page.eval(`document.querySelector('button[type=submit][form=document-share-form]').click(); return true`)
  await app.waitFor(`return !document.querySelector('[data-document-share]')`, 'the share sheet closes on save')
  await app.waitFor(`return Boolean(document.querySelector('[data-document-scan-add]'))`, 'the signed scan button')
  await app.screenshot('t145-issued-390')
})
