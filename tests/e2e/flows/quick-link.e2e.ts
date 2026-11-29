// Owner Q78 (29.11): «Ctrl+Alt+Enter пусть создаёт слинкованную операцию (с «Повторить»)». Quick add saves the
// operation and opens the next one as «Повторить» of it on its date; saving that one puts both in one chain.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = `${DIALOG} #quick-amount`
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

/** `unlock` keeps the locale of a session another file opened: this file reads Russian texts (put back after each). */
async function russian(app: App) {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('ru'); return true`,
  )
}

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false;
      const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('en'); return true`,
    )
  } finally {
    await app.close()
  }
})

async function pickFirstCategory(app: App) {
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
}

/** The chain of the saved operation with this amount, or `''`. */
const flowOf = (app: App, amount: string) =>
  app.page.eval<string>(`${IPC}
    const tx = (await call('list_transactions', {})).find((entry) => JSON.stringify(entry).includes('"amount":"${amount}"'))
    return tx ? (JSON.stringify(tx).match(/"flow_id":"([^"]+)"/)?.[1] ?? '') : 'missing'`)

test('Q78: Ctrl Alt Enter saves, opens the next one prefilled, and the two share one chain', async ({ app }) => {
  await russian(app)
  await app.at('/')
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.type(AMOUNT, '1234')
  await pickFirstCategory(app)
  const category = await app.text(`${DIALOG} #quick-category`)
  await app.page.eval(
    `document.querySelector('#quick-add-form').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, altKey: true, bubbles: true })); return true`,
  )
  await app.waitFor(
    `return /цепочк/.test(document.querySelector('${DIALOG}')?.closest('[role="dialog"]')?.querySelector('h2')?.textContent ?? document.querySelector('${DIALOG} h2')?.textContent ?? '')`,
    'the next one, in a chain',
  )
  // Prefilled as «Повторить»: the same amount and category.
  expect((await app.value(AMOUNT)).replace(/\s/g, '')).toBe('1234')
  expect(await app.text(`${DIALOG} #quick-category`)).toBe(category)
  await app.type(AMOUNT, '4321')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')

  await app.waitFor(
    `${IPC} const all = JSON.stringify(await call('list_transactions', {})); return all.includes('"amount":"4321"')`,
    'the second operation',
  )
  await app.waitFor(
    `${IPC} const tx = (await call('list_transactions', {})).find((entry) => JSON.stringify(entry).includes('"amount":"1234"')); return /"flow_id":"/.test(JSON.stringify(tx))`,
    'the chain',
  )
  const first = await flowOf(app, '1234')
  expect(first).toBeTruthy()
  expect(await flowOf(app, '4321')).toBe(first)
})

test('Q78: «⋯» next to the save button has «Сохранить и связать» on a phone', async ({ app }) => {
  await russian(app)
  await app.at('/', { width: 390 })
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = true; return true`,
  )
  await app.waitFor(`return document.querySelector('[data-quick-save-menu]') !== null`, 'the save menu')
  const heights = await app.page.eval<number[]>(
    `return ['[data-quick-save-menu]', '[data-quick-add-submit]'].map((sel) => Math.round(document.querySelector(sel).getBoundingClientRect().height))`,
  )
  expect(heights[0]).toBe(heights[1])
  await app.click('[data-quick-save-menu]')
  await app.waitFor(
    `return [...document.querySelectorAll('[role="dialog"] button')].some((el) => /Сохранить и связать/.test(el.textContent))`,
    'the item',
  )
})
