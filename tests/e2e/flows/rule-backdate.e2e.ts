// Q114 (owner 29.11, «автоматизация не работает»): a rule made with «Новое правило» — «По расписанию, со счёта Карта
// RUB, 21-е число → Записать расход 99, на что: Интернет», asking «да» — is backdated with «⋯ → Задним числом» from the
// 1st of last month: the toast says how many questions were made and leads to «Нужно сделать»; Home lists them; «Да» on
// each books −99 «Интернет» from «Карта RUB» on its 21st.
import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'

// Q116: the panel of «Автоматизации» holds the goal forms now; the rule builder is its own page.
const PANEL = '[data-rule-page]'
const PICKER = '[data-overlay="option-picker"]'
const STORES = '[data-overlay="store-select"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const NAME = 'По расписанию → Записать расход'
const overlays = `[...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('en'); return true`,
    )
  } finally {
    await app.close()
  }
})

const row = (label: string) =>
  `[...document.querySelectorAll('${PANEL} [data-setting-row]')].find((el) => el.querySelector('[data-setting-row-label]')?.textContent.trim() === ${JSON.stringify(label)})`

/** A real mouse press and release in the middle of an element (a menu or a popover opens on the pointer). */
async function press(app: App, find: string, what: string) {
  await app.waitFor(`return Boolean(${find})`, what)
  const [left, top] = await app.page.eval<number[]>(
    `const el = ${find}; el.scrollIntoView({ block: 'center' }); const box = el.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]`,
  )
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    })
}

async function choose(app: App, label: string, option: string) {
  await press(app, row(label), `the «${label}» row`)
  await app.clickText(`${PICKER} button`, `^${option}`)
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the picker closed')
}

async function chooseStore(app: App, label: string, name: string) {
  await press(app, row(label), `the «${label}» row`)
  await app.waitFor(`return document.querySelector('${STORES}') !== null`, `the «${label}» picker`)
  await app.clickText(`${STORES} [data-tree-row]`, name)
  await app.waitFor(`return document.querySelector('${STORES}') === null`, 'the wallets closed')
}

async function typeAmount(app: App, label: string, amount: string) {
  await press(app, row(label), `the «${label}» row`)
  await app.type('[data-overlay="rule-value"] input', amount)
  await app.clickText('[data-overlay="rule-value"] button', '^Готово')
  await app.waitFor(`return document.querySelector('[data-overlay="rule-value"]') === null`, 'the field closed')
}

/** The expenses the rule booked, as `[local day, amount, category, store name]`, oldest first. */
async function booked(app: App, id: string): Promise<[string, string, string, string][]> {
  return app.page.eval(`const { mockTransactions, mockStores } = await import('/src/shared/api/mock/demo.ts')
    const day = (stamp) => { const date = new Date(stamp); return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0') }
    return mockTransactions
      .filter((tx) => tx.payment?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})
      .map((tx) => [day(tx.payment.meta.timestamp), tx.payment.amount, tx.payment.meta.categories[0],
        mockStores.find((store) => store.id === tx.payment.store_id)?.name])
      .sort((left, right) => left[0].localeCompare(right[0]))`)
}

test('Q114: a rule on the 21st backdated from the 1st of last month asks for each 21st; «Да» books −99 on that day', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('ru'); return true`,
  )
  await app.at('/automations/rule')
  await app.page.viewport(1440, 900, false)
  await choose(app, 'Событие', 'По расписанию')
  await chooseStore(app, 'Со счёта', 'Карта RUB')
  await choose(app, 'День', '21-е число')
  await choose(app, 'Действие', 'Записать расход')
  await typeAmount(app, 'Сколько', '99')
  await choose(app, 'На что', 'Интернет')
  await app.click(`${PANEL} [data-tour="rule-actions"] button`)
  const id = await app.page.eval<string>(`${CALL}
    for (let tries = 0; tries < 50; tries++) {
      const flow = (await call('list_workflows')).find((entry) => entry.graph.includes('"day":21') && entry.graph.includes('"99"'))
      if (flow) return flow.id
      await new Promise((done) => setTimeout(done, 100))
    }
    return ''`)
  expect(id).not.toBe('')
  // The bare amount goes with the wallet's currency: the core needs it to book (Q114).
  expect(
    await app.page.eval<string>(`${CALL} return (await call('get_workflow', { id: ${JSON.stringify(id)} })).graph`),
  ).toMatch(/"asset":"[A-Z]+"/)

  // The 21sts from the 1st of last month up to now: last month's, and this month's once it has come.
  const [start, days] = await app.page.eval<[string, string[]]>(`const now = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const days = [0, 1].map((shift) => new Date(now.getFullYear(), now.getMonth() - 1 + shift, 21, 9))
      .filter((date) => date <= now).map((date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()))
    return [first.getFullYear() + '-' + pad(first.getMonth() + 1) + '-01', days]`)

  await app.unlock({ locale: 'ru' })
  await app.at(`/automations?edit=${id}&kind=scheme`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
  await press(
    app,
    `document.querySelector('[data-automation-editor-head] button[aria-haspopup="menu"]')`,
    'the editor menu',
  )
  await app.clickText('[role="menuitem"]', '^Задним числом')
  await app.waitFor(`return ${overlays}.includes('automation-backdate')`, 'the back-dated run dialog')
  await app.waitFor(
    `return document.querySelector('[data-backdate-schedule]')?.textContent.includes('21')`,
    'the rule’s schedule',
  )
  // The dialog starts at the earliest missed day once the list is read (Q88); then «Начиная с» = the 1st of last month.
  await app.waitFor(`return document.querySelector('[data-backdate-days]') !== null`, 'the missed days')
  await app.click('[data-backdate-from]')
  const cell = `[data-slot="calendar-cell-trigger"][data-value="${start}"]:not([data-outside-view])`
  const shownMonth = `return document.querySelector('[data-slot="calendar-cell-trigger"]:not([data-outside-view])')?.dataset.value?.slice(0, 7) ?? ''`
  for (let step = 0; step < 4 && !(await app.exists(cell)); step++) {
    const later = start.slice(0, 7) > (await app.page.eval<string>(shownMonth))
    await app.click(later ? '[data-slot="calendar-next-button"]' : '[data-slot="calendar-prev-button"]')
  }
  await press(app, `document.querySelector('${cell}')`, 'the start day')
  await app.waitFor(
    `return document.querySelector('[data-backdate-from]')?.textContent.trim().startsWith('1 ')`,
    'the start picked',
  )
  await app.waitFor(
    `return document.querySelector('[data-backdate-question]')?.textContent.includes('Создать ${days.length} напоминани')`,
    'the questions to create',
  )
  await app.click('button[form="automation-backdate-form"]')
  await app.waitFor(`return !${overlays}.includes('automation-backdate')`, 'the dialog closes')
  await app.waitFor(
    `return document.body.textContent.includes('Создано ${days.length} напоминани') && document.body.textContent.includes('Нужно сделать ›')`,
    'the toast leads to «Нужно сделать»',
  )
  expect(await booked(app, id)).toEqual([])

  await app.at('/', { width: 1280 })
  // Home lists the oldest to-dos first and only a few: questions left by earlier flows may push ours below the cut.
  const todos = await app.page.eval<number>(`${CALL}
    const today = await call('get_dashboard_today')
    return today.todos.filter((todo) => todo.kind === 'question' && todo.source_id === ${JSON.stringify(id)}).length`)
  expect(todos).toBe(days.length)
  await app.waitFor(`return document.querySelector('[data-home-todo]') !== null`, 'the to-dos')
  await app.page.eval(`document.querySelector('[data-home-todo-more]')?.click(); return true`)
  await app.waitFor(
    `return [...document.querySelectorAll('[data-home-todo]')].filter((el) => el.textContent.includes(${JSON.stringify(NAME)})).length === ${days.length}`,
    'the questions on Home',
  )

  await app.at('/automations/journal', { width: 1280 })
  for (const day of days) {
    const label = await app.page.eval<string>(`const { formatDayMonth } = await import('/src/shared/lib/format.ts')
      return formatDayMonth(${JSON.stringify(day)})`)
    const question = `[...document.querySelectorAll('[data-journal-confirm]')].find((el) =>
      el.textContent.includes(${JSON.stringify(NAME)}) && el.textContent.includes(${JSON.stringify(label)}))`
    await app.waitFor(`return Boolean(${question})`, 'the question in the journal')
    await app.page.eval(`${question}.click(); return true`)
    await app.waitFor(`return ${overlays}.includes('automation-confirm')`, 'the «Записать?» dialog')
    await app.click('[data-automation-yes]')
    await app.waitFor(`return !${overlays}.includes('automation-confirm')`, 'the dialog closes')
  }
  expect(await booked(app, id)).toEqual(days.map((day) => [day, '99', 'internet', 'Карта RUB']))

  // Date-proof: the list opens on the booked days, not on the current month (on the 1st it holds none of them).
  await app.at(`/transactions?from=${days[0]}&to=${days.at(-1)}`, { width: 1280 })
  await app.waitFor(
    `return document.body.textContent.includes('Интернет') && document.body.textContent.includes('99')`,
    'the expenses',
  )
  await app.screenshot('q114-rule-backdate-transactions')
})
