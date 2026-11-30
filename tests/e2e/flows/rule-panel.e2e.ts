// Owner Q87 (29.11): the rule panel of «Правила и схемы» must not jump while its values change — every row is one line
// of one height (a long value ends in «…»), «Сохранить» stays where it is; «Куда» of a transfer opens its picker.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

// Q116: the panel of «Автоматизации» holds the goal forms now; the rule builder is its own page.
const PANEL = '[data-rule-page]'
const PICKER = '[data-overlay="option-picker"]'
const STORES = '[data-overlay="store-select"]'
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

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

/** A real mouse press and release in the middle of an element: a focus ring and a popover react as for the owner. */
async function press(app: App, find: string, what: string) {
  await app.waitFor(`return Boolean(${find})`, what)
  const [left, top] = await app.page.eval<number[]>(
    `const box = (${find}).getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]`,
  )
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', { type, x: left, y: top, button: 'left', clickCount: 1 })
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

interface Frame {
  save: number
  width: number
  rows: number[]
}
const measure = (app: App) =>
  app.page.eval<Frame>(`
    const panel = document.querySelector('${PANEL}')
    const save = [...panel.querySelectorAll('[data-tour="rule-actions"] button')][0]
    return {
      save: Math.round(save.getBoundingClientRect().top),
      width: Math.round(panel.getBoundingClientRect().width),
      rows: [...panel.querySelectorAll('[data-setting-row]')].map((el) => Math.round(el.getBoundingClientRect().height)),
    }`)

async function russian(app: App) {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('ru'); return true`,
  )
}

for (const width of [1440, 1100]) {
  test(`Q87: the rule panel keeps «Сохранить», its width and the rows' height while values change (${width})`, async ({
    app,
  }) => {
    await russian(app)
    await app.at('/automations/rule')
    await app.page.viewport(width, 900, false)
    await app.waitFor(`return document.querySelector('${PANEL} [data-tour="rule-actions"]') !== null`, 'the rule panel')
    const start = await measure(app)
    expect(new Set(start.rows)).toEqual(new Set([44]))
    const steps: [string, () => Promise<void>][] = [
      ['schedule', () => choose(app, 'Событие', 'По расписанию')],
      ['long account', () => chooseStore(app, 'Со счёта', 'Инвестиционные продукты')],
      ['amount', () => typeAmount(app, 'Сколько', '1234567890')],
      ['income', () => choose(app, 'Событие', 'Пришёл доход')],
      ['schedule again', () => choose(app, 'Событие', 'По расписанию')],
    ]
    for (const [what, step] of steps) {
      await step()
      const now = await measure(app)
      expect({ what, ...now }).toEqual({ what, ...start })
    }
    const value = await app.page.eval<{ title: string; clipped: boolean }>(`
      const value = (${row('Со счёта')}).querySelector('[data-setting-row-value]')
      return { title: value.title, clipped: value.scrollWidth >= value.clientWidth }`)
    expect(value.title).toContain('Инвестиционные продукты')
    await app.screenshot(`q87-rule-panel-${width}`)
  })
}

test('Q87: «Куда» opens its picker; the picked wallet is shown and saved into the rule', async ({ app }) => {
  await russian(app)
  await app.at('/automations/rule')
  await app.page.viewport(1440, 900, false)
  await choose(app, 'Событие', 'Пришёл доход')
  await chooseStore(app, 'На счёт', 'Карта RUB')
  await choose(app, 'Действие', 'Перевести')
  await typeAmount(app, 'Сколько', '30000')
  await chooseStore(app, 'Куда', 'Наличные')
  expect(await app.page.eval<string>(`return (${row('Куда')}).textContent.trim()`)).toContain('Наличные')
  expect(await app.text(`${PANEL} [data-tour="rule-summary"]`)).toContain('на «Наличные»')
  await app.click(`${PANEL} [data-tour="rule-actions"] button`)
  await app.waitFor(
    `${IPC} const all = await call('list_workflows'); return all.some((flow) => flow.graph.includes('"to":{"store"') && flow.graph.includes('30000'))`,
    'the rule saved with its «Куда»',
  )
})

test('Q87: «Куда» offers «Люди и компании»; a contact is shown, said in the sentence and saved as the transfer’s side', async ({
  app,
}) => {
  await russian(app)
  await app.at('/automations/rule')
  await app.page.viewport(1440, 900, false)
  await choose(app, 'Событие', 'Пришёл доход')
  await chooseStore(app, 'На счёт', 'Карта RUB')
  await choose(app, 'Действие', 'Перевести')
  await typeAmount(app, 'Сколько', '30000')
  await press(app, row('Куда'), 'the «Куда» row')
  await app.waitFor(
    `return document.querySelector('${STORES} [data-side-contacts] button') !== null`,
    'the people and companies',
  )
  expect(await app.exists(`${STORES} [data-picker-section="other"]`)).toBe(true)
  const name = await app.page.eval<string>(
    `const first = document.querySelector('${STORES} [data-side-contacts] button'); const name = first.querySelector('.truncate')?.textContent.trim() ?? first.textContent.trim(); first.click(); return name`,
  )
  await app.waitFor(`return document.querySelector('${STORES}') === null`, 'the picker closed')
  expect(await app.page.eval<string>(`return (${row('Куда')}).textContent.trim()`)).toContain(name)
  expect(await app.text(`${PANEL} [data-tour="rule-summary"]`)).toContain(`→ ${name}`)
  await app.click(`${PANEL} [data-tour="rule-actions"] button`)
  await app.waitFor(
    `${IPC} const all = await call('list_workflows'); return all.some((flow) => flow.graph.includes('"contact_id"') && flow.graph.includes('30000'))`,
    'the rule saved with the contact',
  )
})

test('Q91: «Куда» → «+ Новый контакт» a company → the rule is saved and its editor names «ООО Ромашка»', async ({
  app,
}) => {
  await russian(app)
  await app.at('/automations/rule')
  await app.page.viewport(1440, 900, false)
  await choose(app, 'Событие', 'Пришёл доход')
  await chooseStore(app, 'На счёт', 'Карта RUB')
  await choose(app, 'Действие', 'Перевести')
  await typeAmount(app, 'Сколько', '30000')
  await press(app, row('Куда'), 'the «Куда» row')
  await app.waitFor(`return document.querySelector('${STORES} [data-contact-create]') !== null`, '«+ Новый контакт»')
  await app.type(`${STORES} input`, 'ООО Ромашка')
  await app.click(`${STORES} [data-contact-create]`)
  await app.waitFor(`return document.querySelector('[data-contact-editor]') !== null`, 'the contact editor')
  expect(await app.value('[data-contact-name]')).toBe('ООО Ромашка')
  await app.clickText('[data-contact-kind] button', '^Компания')
  await app.click('[data-contact-save]')
  await app.waitFor(`return document.querySelector('[data-contact-editor]') === null`, 'the editor closed')
  await app.waitFor(`return (${row('Куда')})?.textContent.includes('ООО Ромашка')`, 'the company on «Куда»')
  await app.click(`${PANEL} [data-tour="rule-actions"] button`)
  const id = await app.page.eval<string>(`${IPC}
    const contacts = await call('list_contacts')
    // Another file (salary-employer) may have made an «ООО Ромашка» company earlier in the run: this test's is the newest.
    const company = contacts.filter((entry) => entry.name === 'ООО Ромашка' && entry.kind === 'company').at(-1)
    for (let tries = 0; tries < 50; tries++) {
      const all = await call('list_workflows')
      const flow = company && all.find((entry) => entry.graph.includes(company.id) && entry.graph.includes('30000'))
      if (flow) return flow.id
      await new Promise((done) => setTimeout(done, 100))
    }
    return ''`)
  expect(id).not.toBe('')
  await app.at(`/automations?edit=${id}&kind=scheme`, { width: 1280 })
  // Q129: the rule opens in «Откладывать» with the company on «Куда», picked from its «Люди и компании».
  await app.waitFor(
    `const to = document.querySelector('[data-automation-editor="edit"] [data-goal-target] [data-goal-to]')
    return Boolean(to?.textContent.includes('ООО Ромашка') && to.dataset.transferContact)`,
    'the editor names the company',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-automation-editor] [data-goal-name]').placeholder`,
    ),
  ).toMatch(/ → ООО Ромашка$/)
  await app.screenshot('q91-rule-editor-contact')
  // Saving the form keeps the company on «Куда».
  await app.click('[data-automation-editor] [data-goal-save]')
  await app.waitFor(`return document.querySelector('[data-automation-editor]') === null`, 'the editor closed')
  const kept = await app.page.eval<string>(
    `${IPC} return (await call('get_workflow', { id: ${JSON.stringify(id)} })).graph`,
  )
  expect(kept).toContain('"contact_id"')
})
