import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const overlays = `return [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

/** A real mouse click in the middle of the first element matching `selector`: what covers it gets the click. */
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

// Q64 (owner, 29.11): a scheme made from «Заплати себе первым» — its card switches off and on, «Проверить» opens the
// check, and «Сделать» names where each transfer goes («перевод → Подушка», not «перевод →»).
test('a scheme from «Заплати себе первым»: its card switches, checks and names its accounts', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const fund = await cushion(app, null)
  try {
    await app.at('/automations?templates=1', { width: 1280 })
    await app.waitFor(
      `return !document.querySelector('[data-template="payYourself"] button').disabled`,
      'the templates',
    )
    // The sheet slides in first: a press during its animation lands nowhere, so press until the form opens.
    for (let attempt = 1; ; attempt++) {
      await press(app, '[data-template="payYourself"] button')
      const opened = await app.waitFor(`${overlays}.includes('template-dialog')`, 'the template form', 1500).then(
        () => true,
        () => false,
      )
      if (opened) break
      if (attempt === 3) throw new Error('the template form did not open')
    }
    await press(app, '#template-target')
    await app.waitFor(`${overlays}.includes('store-select')`, 'the account picker')
    await app.page.eval(
      `[...document.querySelectorAll('[data-overlay="store-select"] button')].find((el) => el.textContent.includes('Наличные')).click(); return true`,
    )
    await press(app, 'button[form="workflow-template-form"]')
    await app.waitFor(`return location.pathname.startsWith('/automations/workflows/')`, 'the new scheme')
    const id = await app.page.eval<string>(`return location.pathname.split('/').at(-1)`)

    await app.at(`/automations?card=${id}`, { width: 1280 })
    await app.waitFor(
      `return document.querySelector('[data-automation-hero]')?.textContent.includes('Заплати себе первым')`,
      'the card',
    )
    const transfers = `return [...document.querySelectorAll('[data-automation-step="do"]')].map((el) => [...el.querySelectorAll('[data-list-row-title], [data-list-row-subtitle]')].map((line) => line.textContent.trim()).join(' '))`
    const expected = ['Сделать перевод → Подушка', 'Сделать перевод → Наличные']
    await app.waitFor(
      `${transfers.replace('return ', 'return JSON.stringify(')}) === ${JSON.stringify(JSON.stringify(expected))}`,
      'the steps naming their accounts',
      5000,
    )
    expect(await app.page.eval<string[]>(transfers)).toEqual(expected)

    await press(app, '[data-automation-switch]')
    await app.waitFor(
      `return document.querySelector('[data-automation-switch]').textContent.includes('Включить')`,
      'switched off',
    )
    expect(await app.text('[data-automation-hero]')).toContain('Правило выключено')
    await press(app, '[data-automation-switch]')
    await app.waitFor(
      `return document.querySelector('[data-automation-switch]').textContent.includes('Выключить')`,
      'switched on',
    )

    await press(app, '[data-automation-check]')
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
