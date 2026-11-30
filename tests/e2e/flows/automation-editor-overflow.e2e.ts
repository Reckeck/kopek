import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const LONG = 'ООО Зингая - VOXIMPLANT, коммуникационная платформа для бизнеса'

/** The owner's «Зарплата» (30.11): an income from a company with a long name, under three categories. */
const seed = `${CALL}
  const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
  const [store] = await call('list_stores')
  const contact = await call('create_contact', { input: { name: ${JSON.stringify(LONG)}, kind: 'company', note: '', accounts: [], group: '', tags: [] } })
  const draft = { ...defaultPayout('salary', 'Зарплата', 'rub'), category: 'salary', storeId: store.id, amount: '90000', contactId: contact.id }
  const input = salaryInput(draft)
  const income = (await call('list_categories')).filter((entry) => entry.group === 'income' && !entry.archived)
  input.template.common.categories = income.slice(0, 3).map((entry) => entry.key)
  const saved = await call('create_automation', { input })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return saved.id`

/** What sticks out past the right edge of the editor (rule 17): the panel's own sideways scroll and every child past it. */
async function overflow(app: App, root: string): Promise<string[]> {
  return app.page.eval<string[]>(`const panel = document.querySelector(${JSON.stringify(root)})
    if (!panel) return ['no editor']
    const edge = panel.getBoundingClientRect().right + 1
    const out = panel.scrollWidth > panel.clientWidth + 1 ? ['scroll ' + panel.scrollWidth + ' > ' + panel.clientWidth] : []
    for (const node of panel.querySelectorAll('*')) {
      const box = node.getBoundingClientRect()
      if (box.width && box.right > edge && !node.closest('[data-category-strip]'))
        out.push(node.tagName.toLowerCase() + '.' + String(node.className).slice(0, 60) + ' ' + Math.round(box.right - edge))
    }
    return out.slice(0, 5)`)
}

async function settle(app: App, root: string) {
  await app.waitFor(`return document.querySelector('${root} [data-goal-form]') !== null`, 'a goal form')
  // An engine without `contain: inline-size` (the owner's WebKitGTK window) lets the chips' full width reach the form.
  await app.page.eval(`if (!document.querySelector('style[data-no-contain]')) {
    const style = Object.assign(document.createElement('style'), { textContent: '[data-category-strip]{contain:none!important}' })
    style.dataset.noContain = ''
    document.head.append(style)
  }
  await new Promise((done) => setTimeout(done, 300))`)
}

/** The harness has 1280 and 390; the owner's window is 1430 wide. */
async function open(app: App, route: string, width: 1280 | 1430 | 390) {
  await app.at(route, { width: width === 390 ? 390 : 1280 })
  if (width === 1430) await app.page.viewport(1430, 900, false)
}

const PANEL = '[data-automation-editor-panel]'
const SHEET = '[data-automation-editor-sheet]'
const GOALS = ['regular', 'setAside', 'remind', 'watch']

// Owner, 30.11: the editor of «Зарплата» was wider than its panel — tabs, the amount's currency, row values clipped.
test('the editor of every goal form fits its panel at 1280 and 1430 and the phone sheet (rule 17)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(seed)
  for (const width of [1430, 1280] as const) {
    await open(app, `/automations?edit=${id}&kind=repeat`, width)
    await settle(app, PANEL)
    expect({ width, form: 'salary', out: await overflow(app, PANEL) }).toEqual({ width, form: 'salary', out: [] })
    for (const goal of GOALS) {
      await open(app, `/automations?new=${goal}`, width)
      await settle(app, PANEL)
      expect({ width, goal, out: await overflow(app, PANEL) }).toEqual({ width, goal, out: [] })
    }
  }
  await open(app, `/automations?edit=${id}&kind=repeat`, 390)
  await settle(app, SHEET)
  expect({ form: 'salary', out: await overflow(app, SHEET) }).toEqual({ form: 'salary', out: [] })
})
