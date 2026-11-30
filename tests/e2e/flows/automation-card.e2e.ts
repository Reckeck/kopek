import { type App, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A real mouse click in the middle of the first element matching `selector`: what covers it gets the click (a menu opens on the pointer). */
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
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    })
}

/** A savings account «Подушка» as the emergency fund (the mock has none), or none again; the account's id. */
async function cushion(app: App, id: string | null): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const id = ${JSON.stringify(id)}
    if (id) {
      await call('emergency_fund_set', { fund: { target_months: 6, avg_months: 6, scope: { store_ids: [], include_children: false } } })
      await call('delete_store', { id })
      return ''
    }
    const input = { name: 'Подушка', kind: 'bank', color: '#16a34a', note: '', parent_id: null, purpose: 'savings' }
    const store = await call('create_store', { input })
    await call('emergency_fund_set', { fund: { target_months: 6, avg_months: 6, scope: { store_ids: [store.id], include_children: false } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return store.id`)
}

/** Open the editor's «⋯» and pick the item whose text matches `pattern`: pressed again while the editor still loads. */
async function editorMenu(app: App, pattern: string) {
  const item = `[...document.querySelectorAll('[role="menuitem"]')].some((el) => new RegExp(${JSON.stringify(pattern)}).test(el.textContent.trim()))`
  for (let attempt = 1; ; attempt++) {
    await press(app, '[data-automation-editor-head] button[aria-haspopup="menu"]')
    const shown = await app.waitFor(`return ${item}`, 'the menu item', 3000).then(
      () => true,
      () => false,
    )
    if (shown) break
    await app.press('Escape')
    if (attempt === 4) throw new Error(`no menu item /${pattern}/`)
  }
  await app.clickText('[role="menuitem"]', pattern)
}

/** Whether the scheme is switched on, as the list reads it. */
const active = (id: string, on: boolean) => `${CALL}
  return (await call('list_my_automations')).find((item) => item.id === ${JSON.stringify(id)})?.active === ${on}`

// Q64 (owner, 29.11), Q129: a scheme made from «Заплати себе первым» — its editor's «⋯» switches it off and on and
// «Проверить» opens the check (the old card's head moved into the editor's «⋯»).
test('a scheme from «Заплати себе первым»: its editor switches and checks it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const fund = await cushion(app, null)
  try {
    // Q116: the templates sheet is gone (its starts are variants inside the goals); the scheme is made from the
    // same template by its command.
    const id = await app.page.eval<string>(`${CALL}
      const template = (await call('workflow_templates')).find((entry) => entry.id === 'pay_yourself_first')
      const cash = (await call('list_stores')).find((store) => store.name === 'Наличные')
      const params = Object.fromEntries(template.fields.map((field) => [field.key, field.default ?? '']))
      params.target = cash.id
      const saved = await call('workflow_from_template', { input: { template_id: template.id, params } })
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return saved.workflow.id`)

    await app.at(`/automations?edit=${id}&kind=scheme`, { width: 1280 })
    await app.waitFor(
      `return document.querySelector('[data-automation-editor-head]')?.textContent.includes('Заплати себе первым')`,
      'the editor',
    )

    await editorMenu(app, '^Выключить')
    await app.waitFor(active(id, false), 'switched off')
    await editorMenu(app, '^Включить')
    await app.waitFor(active(id, true), 'switched on')

    await editorMenu(app, '^Проверить')
    await app.waitFor(`return document.querySelector('[data-simulation]') !== null`, 'the check')
    await app.waitFor(
      `return document.querySelector('[data-simulation] [data-slot="skeleton"]') === null`,
      'the check result',
    )
    await press(app, '[data-simulation-close]')
    await app.waitFor(`return document.querySelector('[data-simulation]') === null`, 'the check closed')
  } finally {
    await cushion(app, fund)
  }
})
