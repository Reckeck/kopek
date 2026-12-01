// T146/T147 (boards «Шаблон: блоки», «Шаблон — десктоп»): an own RU invoice template from the pack; a block moves,
// the terms get a field from the picker, undo / redo, «Проверить», a new version; the desktop shows three panes.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('own template: new, edit on a phone, save a version', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/documents/templates', { width: 390 })
  await app.click('[data-templates-new]')
  await app.type('[data-template-new-name]', 'Мой счёт')
  await app.page.eval(`document.querySelector('button[type=submit][form=template-new-form]').click(); return true`)
  await app.waitFor(`return Boolean(document.querySelector('[data-template-blocks]'))`, 'the editor opens')

  await app.click('[data-template-block-open="terms"]')
  await app.type('[data-template-text]', 'Оплата до')
  await app.page.eval(`document.querySelector('button[type=submit][form=template-block-form]').click(); return true`)
  await app.waitFor(
    `return document.querySelector('[data-template-preview-block="terms"]')?.textContent.includes('Оплата до')`,
    'the preview shows the terms',
  )
  await app.click('[data-template-undo]')
  await app.waitFor(
    `return !document.querySelector('[data-template-preview-block="terms"]')?.textContent.includes('Оплата до')`,
    'undo takes the text back',
  )
  await app.click('[data-template-redo]')
  await app.click('[data-template-save]')
  await app.waitFor(
    `${CALL} const list = await call('list_document_templates'); return list[0]?.versions.length === 2`,
    'version 2 is saved',
  )
  const text = await app.page.eval<string>(
    `${CALL} const list = await call('list_document_templates');
     return list[0].versions[1].blocks.find((block) => block.kind === 'terms').text`,
  )
  expect(text).toBe('Оплата до')
  await app.screenshot('t146-template-390')

  await app.at(`${await app.page.eval<string>('return location.pathname')}`, { width: 1280 })
  await app.waitFor(`return Boolean(document.querySelector('[data-template-side]'))`, 'three panes on a desktop')
  await app.click('[data-template-preview-block="footer"]')
  await app.waitFor(
    `return Boolean(document.querySelector('[data-template-editor="footer"]'))`,
    'the block opens on the right',
  )
  await app.screenshot('t147-template-1280')
})
