import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const overlays = `return [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

/** A real mouse click in the middle of the first element matching `selector` (a menu opens on the pointer). */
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

/** Open the card's «⋯» and pick the item whose text matches `pattern`: pressed again while the card still loads. */
async function cardMenu(app: App, pattern: string) {
  const item = `[...document.querySelectorAll('[role="menuitem"]')].some((el) => new RegExp(${JSON.stringify(pattern)}).test(el.textContent.trim()))`
  for (let attempt = 1; ; attempt++) {
    await press(app, '[data-automation-card] header button[aria-haspopup="menu"]')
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

// Q76 (owner, 29.11): «От кого» of «Зарплата» — a new employer made inline — goes into the template, the card says
// «от ООО Ромашка», and the income a run books names the employer.
test('a salary from a new employer books its income from that contact', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=salary')
  await app.waitFor(`return document.querySelector('#salary-contact') !== null`, 'the salary form with «От кого»')

  await app.click('#salary-contact')
  await app.waitFor(`${overlays}.includes('contact-select')`, 'the contact picker')
  await app.type('[data-overlay="contact-select"] input', 'ООО Ромашка')
  await app.click('[data-contact-create]')
  await app.waitFor(`return document.querySelector('[data-contact-editor]') !== null`, 'the contact editor')
  expect(await app.value('[data-contact-name]')).toBe('ООО Ромашка')
  await app.click('[data-contact-save]')
  await app.waitFor(
    `return document.querySelector('#salary-contact')?.textContent.includes('ООО Ромашка')`,
    'the employer picked',
  )
  const kind = await app.page.eval<string>(`${CALL}
    return (await call('list_contacts')).filter((contact) => contact.name === 'ООО Ромашка').at(-1)?.kind`)
  expect(kind).toBe('company')

  await app.type('#salary-0-amount', '90000')
  await app.click('[form="salary-form"]')
  await app.waitFor(`return document.querySelector('#salary-form') === null`, 'the form closed')

  const [id, contactId] = await app.page.eval<[string, string]>(`${CALL}
    // Another file may have made an «ООО Ромашка» of its own earlier in the run: this test's is the newest.
    const contact = (await call('list_contacts')).filter((entry) => entry.name === 'ООО Ромашка').at(-1)
    const made = (await call('list_automations')).filter((entry) => entry.template.topup?.meta.contact_id === contact.id)
    return [made[0]?.id, contact.id]`)
  expect(id).toBeTruthy()

  await app.at(`/automations?card=${id}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-automation-step="do"]')?.textContent.includes('от ООО Ромашка')`,
    'the card names the employer',
  )

  // Q62b/Q82: a back-dated run from a start leaves the questions «Записать?»; answered «да», one books the income on its day.
  await cardMenu(app, '^Запустить задним числом')
  await app.waitFor(`${overlays}.includes('automation-backdate')`, 'the back-dated run dialog')
  await app.waitFor(`return document.querySelector('[data-backdate-days]') !== null`, 'the paydays to ask for')
  await app.click('button[form="automation-backdate-form"]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-backdate')`, 'the dialog closes')
  const waitId = await app.page.eval<string>(`${CALL}
    return (await call('list_workflow_waits')).find((wait) => wait.kind === 'confirm' && wait.workflow_id === ${JSON.stringify(id)} && wait.as_of)?.id`)
  expect(waitId).toBeTruthy()
  await app.at('/automations/journal', { width: 1280 })
  await app.click(`[data-journal-confirm="${waitId}"]`)
  await app.waitFor(`${overlays}.includes('automation-confirm')`, 'the «Записать?» dialog')
  await app.click('[data-automation-yes]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-confirm')`, 'the dialog closes')
  await app.waitFor(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})`,
    'the booking',
  )

  const contacts = await app.page.eval<
    (string | null)[]
  >(`const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return mockTransactions
      .filter((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})
      .map((tx) => tx.topup.meta.contact_id)`)
  expect(contacts).toEqual([contactId])

  await app.at(`/contacts/${contactId}`)
  await app.waitFor(
    `return document.querySelector('[data-contact-stat="incomes"]')?.textContent.includes('Доходы от ООО Ромашка')`,
    'the contact page counts the income',
  )
})

// Q76: the row of «Регулярные» says who pays the salary, and «Изменить» opens «Регулярный платёж» with it filled in.
test('a salary from a contact shows «от …» in its row and keeps the contact when edited', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = mockStores.find((store) => store.kind === 'bank' && !store.archived)
    const draft = { ...defaultPayout('salary', 'Зарплата Q76', 'rub'), category: 'salary', storeId: card.id, amount: '90000', varies: false, contactId: 'mock-contact-sergey' }
    const made = await call('create_automation', { input: salaryInput(draft) })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return made.id`)
  const name = await app.page.eval<string>(`${CALL}
    return (await call('list_contacts')).find((contact) => contact.id === 'mock-contact-sergey').name`)
  await app.at('/money/regular')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-regular-row]')].some((row) => row.textContent.includes('Зарплата Q76') && row.textContent.includes('от ${name}'))`,
    'the row names the payer',
  )

  await app.at(`/money/regular?edit=${id}`)
  await app.waitFor(
    `return document.querySelector('#regular-contact')?.textContent.includes(${JSON.stringify(name)})`,
    'the contact filled in',
  )
  expect(await app.text('#regular-contact')).toMatch(/От кого/)
  await app.click('[data-regular-save]')
  await app.waitFor(`return document.querySelector('[data-regular-payment]') === null`, 'the sheet closed')
  const kept = await app.page.eval<string | null>(`${CALL}
    return (await call('list_automations')).find((entry) => entry.id === ${JSON.stringify(id)}).template.topup.meta.contact_id`)
  expect(kept).toBe('mock-contact-sergey')
})
