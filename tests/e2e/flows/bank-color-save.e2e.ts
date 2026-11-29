// Owner Q101 (29.11): «Цвет и заметка» on a bank failed with «Эта настройка не относится к этому кошельку»: the dialog
// sent the bank's binding, which the core takes only on a sub-account. The colour saves and tints the icon.
import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

test('Q101: a bank saves its colour and the icon takes it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/')
  const bankId = await app.page.eval<string>(
    `${IPC} const stores = await call('list_stores');
     return stores.find((store) => store.kind === 'bank' && !store.parent_id && !store.archived)?.id ?? ''`,
  )
  expect(bankId).not.toBe('')
  await app.at(`/stores/${bankId}`)
  await app.waitFor(`return document.querySelector('[data-account-color-note]') !== null`, 'the account settings')
  await app.click('[data-account-color-note]')
  await app.waitFor(`return document.querySelector('[data-account-colors]') !== null`, 'the colour dialog')
  const swatch = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-account-color]')].map((el) => el.dataset.accountColor).find((color) => color !== 'none') ?? ''`,
  )
  expect(swatch).not.toBe('')
  await app.click(`[data-account-color="${swatch}"]`)
  await app.click('[data-form-dialog-submit][form="account-color-note"]')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-sonner-toast]')].some((el) => /Счёт сохранён/.test(el.textContent))`,
    'the success toast',
  )
  await app.waitFor(`return document.querySelector('[data-account-colors]') === null`, 'the dialog closed')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-store-color]')].some((el) => el.dataset.storeColor?.toLowerCase() === '${swatch.toLowerCase()}')`,
    'the icon tinted',
  )
  const saved = await app.page.eval<string>(
    `${IPC} return (await call('list_stores')).find((store) => store.id === '${bankId}')?.color ?? ''`,
  )
  expect(saved.toLowerCase()).toBe(swatch.toLowerCase())
  await app.screenshot('q101-bank-color-saved')
})
