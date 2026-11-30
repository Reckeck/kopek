// T85 (spec redesign-b B13): a template is deleted with «Отменить»; one an automation uses is refused with the core's
// words and offered «В архив».
import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const SHEET = '[data-overlay="quick-templates"]'
const OPEN = `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts');`
const LIST = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A real pointer press: the «⋯» menu opens on pointer down. */
async function press(app: App, selector: string) {
  await app.waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', { type, x: left, y: top, button: 'left', clickCount: 1 })
}

async function rowMenu(app: App, name: string, pattern: string) {
  await press(app, `${SHEET} [data-template-row="${name}"] button[aria-haspopup="menu"]`)
  await app.waitFor(
    `return [...document.querySelectorAll('[role="menuitem"]')].some((el) => new RegExp(${JSON.stringify(pattern)}).test(el.textContent.trim()))`,
    'the menu item',
  )
  await app.clickText('[role="menuitem"]', pattern)
}

const exists = (name: string) =>
  `${LIST} return (await call('list_operation_templates')).some((entry) => entry.name === '${name}')`
const archived = (name: string) =>
  `${LIST} return (await call('list_operation_templates')).find((entry) => entry.name === '${name}')?.archived === true`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

test('delete with «Отменить», and «В архив» when an automation uses the template', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.page.eval(`${LIST}
    const [store] = await call('list_stores')
    const base = { kind: 'expense', categories: ['groceries'], comment: '', store_id: store.id }
    await call('create_operation_template', { input: { ...base, name: 'Аренда T85' } })
    const used = await call('create_operation_template', { input: { ...base, kind: 'income', categories: ['salary'], name: 'Зарплата T85' } })
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const draft = { ...defaultPayout('salary', 'Зарплата T85 auto', 'rub'), category: 'salary', storeId: store.id, amount: '1000' }
    await call('create_automation', { input: { ...salaryInput(draft), operation_template_id: used.id } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    ${OPEN} openQuickAdd({ kind: 'payment', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.click(`${DIALOG} [data-templates-manage]`)

  // A plain delete: gone, then back by «Отменить» in the toast.
  await rowMenu(app, 'Аренда T85', '^Delete$')
  await app.waitFor(`return !(await (async () => { ${exists('Аренда T85')} })())`, 'the template to be deleted')
  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(`return (async () => { ${exists('Аренда T85')} })()`, 'the template back')
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-template-row="Аренда T85"]') !== null`,
    'its row back',
  )

  // In use by an automation: the core's words under the row, «В архив» archives it.
  await rowMenu(app, 'Зарплата T85', '^Delete$')
  await app.waitFor(
    `return /Зарплата T85 auto/.test(document.querySelector('${SHEET} [data-template-row="Зарплата T85"] [data-template-refused]')?.textContent ?? '')`,
    'the refusal naming the automation',
  )
  expect(await app.page.eval<boolean>(exists('Зарплата T85'))).toBe(true)
  await app.clickText(`${SHEET} [data-template-refused] button`, '^Archive$')
  await app.waitFor(`return (async () => { ${archived('Зарплата T85')} })()`, 'the template archived')
})
