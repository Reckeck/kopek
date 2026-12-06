import { expect, test } from '../harness/app'
import { CALL, paymentId, openCard, pickMenuItem } from './ops-extras.helpers'

const ROW_MENU = (index: number) => `[data-attachments] [data-attachment-row]:nth-of-type(${index}) button[aria-label]`

// Piece 2 of the lost features: the card of an operation lists its files and links; a row opens, saves a copy,
// renames and deletes (with the undo of the toast).
for (const [index, width] of ([1280, 390] as const).entries()) {
  test(`the operation card lists its files: open, save a copy, rename, delete at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/operations', { width })
    const id = await paymentId(app, index)
    await app.page.eval(`${CALL}
      const owner = { kind: 'tx', id: '${id}' }
      await call('add_attachment_file', { input: { owner, name: 'чек.pdf', mime: 'application/pdf', data_base64: 'aGVsbG8=' } })
      await call('add_attachment_link', { input: { owner, url: 'https://t.me/skycapital/1842', title: 'Чат' } })
      window.__opened = []
      window.open = (url) => { window.__opened.push(String(url)); return null }
      return true`)
    await openCard(app, id)
    await app.waitFor(
      `return document.querySelectorAll('[data-attachments] [data-attachment-row]').length === 2`,
      'two rows',
    )
    expect(await app.text('[data-attachments]')).toContain('Файлы и ссылки · 2')

    await app.click('[data-attachments] [data-attachment-row] button')
    await app.waitFor(`return window.__opened.length === 1`, 'the file opened')

    await pickMenuItem(app, ROW_MENU(1), '^Сохранить как')
    if (width > 390)
      await app.waitFor(`return document.body.textContent.includes('Сохранено: чек.pdf')`, 'the saved toast')

    await pickMenuItem(app, ROW_MENU(1), '^Переименовать')
    await app.type('[data-attachments] input', 'Чек из магазина.pdf')
    await app.press('Enter')
    await app.waitFor(
      `return document.querySelector('[data-attachments]').textContent.includes('Чек из магазина.pdf')`,
      'renamed',
    )

    await app.screenshot(`ops-extras-attachments-${width}`)
    await pickMenuItem(app, ROW_MENU(2), '^Удалить')
    await app.waitFor(
      `return document.querySelectorAll('[data-attachments] [data-attachment-row]').length === 1`,
      'one row left',
    )
    expect(await app.text('[data-attachments]')).toContain('Файлы и ссылки · 1')
  })
}
