import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
/** «Карта RUB» of the demo (sub-accounts are not seeded in every run: else a card, else a bank account). */
const CARD = `['Карта RUB'].map((name) => mockStores.find((store) => store.name === name))[0]
  ?? mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')`
const overlays = `return [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

/** The operations an automation booked, as `[timestamp, amount, category, store id]`, oldest first. */
async function booked(app: App, id: string): Promise<[string, string, string, string][]> {
  return app.page.eval(`const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return mockTransactions
      .filter((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})
      .map((tx) => [tx.topup.meta.timestamp, tx.topup.amount, tx.topup.meta.categories[0], tx.topup.store_id])
      .sort((left, right) => left[0].localeCompare(right[0]))`)
}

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

/** The open questions «Записать?» of a workflow, as `[as_of, wait id]`, oldest first. */
async function questions(app: App, id: string): Promise<[string, string][]> {
  return app.page.eval(`${CALL}
    return (await call('list_workflow_waits'))
      .filter((wait) => wait.kind === 'confirm' && wait.workflow_id === ${JSON.stringify(id)} && wait.as_of)
      .map((wait) => [wait.as_of, wait.id])
      .sort((left, right) => left[0].localeCompare(right[0]))`)
}

// Q82 (owner 29.11): «Задним числом…» takes the chosen date as a start: a salary made today, started from the
// 1st two months ago, gets the question «Записать?» for every payday its schedule would have run since then — never one
// on the start day itself; nothing is booked, the journal marks them «задним числом». A second run finds nothing left.
test('a salary run as of a past start asks for every payday since then and books nothing', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultPayout('salary', 'Зарплата Q82', 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
    const made = (await call('create_automation', { input: salaryInput(draft) })).id
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return made`)
  const start = await app.page.eval<string>(
    // Q88: the dialog starts at the earliest day missed since the 1st two months ago.
    `const now = new Date(); return new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()`,
  )
  const missed = await app.page.eval<{ at: string; date: string }[]>(
    `${CALL} return call('missed_workflow_occurrences', { input: { id: ${JSON.stringify(id)}, from: ${JSON.stringify(start)} } })`,
  )
  expect(missed.length).toBeGreaterThanOrEqual(1)
  await app.at(`/automations?edit=${id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
  await editorMenu(app, '^Задним числом')
  await app.waitFor(`${overlays}.includes('automation-backdate')`, 'the back-dated run dialog')
  await app.waitFor(
    `return document.querySelector('[data-backdate-question]')?.textContent.includes('Создать ${missed.length} напоминани')`,
    'the list of reminders to create',
  )
  await app.click('button[form="automation-backdate-form"]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-backdate')`, 'the dialog closes')
  await app.waitFor(`return document.body.textContent.includes('Создано ${missed.length} напоминани')`, 'the toast')

  const asked = (await questions(app, id)).map(([at]) => at)
  expect(asked).toEqual(missed.map(({ at }) => at))
  expect(asked).not.toContain(start)
  expect(await booked(app, id)).toEqual([])
  await app.waitFor(
    `return [...document.querySelectorAll('[data-goal-run]')].some((row) => row.textContent.includes('задним числом'))`,
    'the journal marks the run',
  )

  await editorMenu(app, '^Задним числом')
  await app.waitFor(`${overlays}.includes('automation-backdate')`, 'the dialog again')
  await app.click('button[form="automation-backdate-form"]')
  await app.waitFor(`return document.body.textContent.includes('С этой даты пропусков нет')`, 'nothing left to create')
  expect((await questions(app, id)).length).toBe(missed.length)
})

// Q62, the owner's acceptance (reworked 29.11): «Зарплата» on the 5th and «Аванс» on the 20th, amount «Меняется —
// спрашивать», to «Карта RUB», made today. «Задним числом (N)» starts at the earliest missed day, asks «Создать N напоминаний: …»
// and leaves one question per missed payday (the workday shift applied), each dated that day, on Home and in the
// journal; nothing is booked. Answering one with the amount typed in books it on its day; the rest stay.
test('a salary made today catches up its missed paydays as questions, answered one by one', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [salaryId, advanceId] = await app.page.eval<[string, string]>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    if (!card) throw new Error('no card: ' + mockStores.map((store) => store.name).join(', '))
    const made = []
    for (const [kind, name] of [['salary', 'Зарплата Q62'], ['advance', 'Аванс Q62']]) {
      // The form asks the usual amount even when it varies (rule 13); the core refuses an empty one.
      const draft = { ...defaultPayout(kind, name, 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
      made.push((await call('create_automation', { input: salaryInput(draft) })).id)
    }
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return made`)
  const from = await app.page.eval<string>(
    `const now = new Date(); return new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()`,
  )
  const missedOf = (id: string) =>
    app.page.eval<{ at: string; date: string }[]>(
      `${CALL} return call('missed_workflow_occurrences', { input: { id: ${JSON.stringify(id)}, from: ${JSON.stringify(from)} } })`,
    )
  const missed = await missedOf(salaryId)
  expect(missed.length).toBeGreaterThanOrEqual(2)
  for (const { date } of missed) expect([0, 6]).not.toContain(new Date(`${date}T12:00`).getDay())

  await app.at(`/automations?edit=${salaryId}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
  // Q88: one «Задним числом (N)» instead of «Догнать пропущенные (N)»; it starts at the earliest missed day.
  await editorMenu(app, `^Задним числом \\(${missed.length}\\)`)
  await app.waitFor(`${overlays}.includes('automation-backdate')`, 'the back-dated run dialog')
  const firstMissed = await app.page.eval<string>(`const { formatDayMonth } = await import('/src/shared/lib/format.ts')
    return formatDayMonth(${JSON.stringify(missed[0].date)})`)
  await app.waitFor(
    `return document.querySelector('[data-backdate-question]')?.textContent.includes('Создать ${missed.length} напоминани')
      && document.querySelector('[data-backdate-days]')?.textContent.startsWith(${JSON.stringify(firstMissed)})`,
    'the list from the earliest missed day',
  )
  await app.click('button[form="automation-backdate-form"]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-backdate')`, 'the dialog closes')
  await app.waitFor(`return document.body.textContent.includes('Создано ${missed.length} напоминани')`, 'the toast')

  expect((await questions(app, salaryId)).map(([at]) => at)).toEqual(missed.map(({ at }) => at))
  expect(await booked(app, salaryId)).toEqual([])
  expect(await missedOf(salaryId)).toEqual([])
  const again = await app.page.eval<string>(`${CALL}
    try {
      await call('catch_up_workflow', { input: { id: ${JSON.stringify(salaryId)}, ats: [${JSON.stringify(missed[0].at)}] } })
      return 'asked'
    } catch (error) { return String(error.message ?? error) }`)
  expect(again).toMatch(/^as_of_not_missed/)

  // The advance on the 20th catches up the same way.
  const advance = await missedOf(advanceId)
  expect(advance.length).toBeGreaterThanOrEqual(2)
  await app.page.eval(`${CALL}
    await call('catch_up_workflow', { input: { id: ${JSON.stringify(advanceId)}, ats: ${JSON.stringify(advance.map(({ at }) => at))} } })
    return true`)
  expect((await questions(app, advanceId)).map(([at]) => at)).toEqual(advance.map(({ at }) => at))

  // Home «Нужно сделать»: the oldest question is first, «за <день>».
  const firstDay = await app.page.eval<string>(`const { formatDayMonth } = await import('/src/shared/lib/format.ts')
    return formatDayMonth(${JSON.stringify(missed[0].date)})`)
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return [...document.querySelectorAll('[data-home-todo]')].some((row) =>
      row.textContent.includes('Зарплата Q62') && row.textContent.includes('за ${firstDay}'))`,
    'the question on Home',
  )

  // The journal: the question of the first payday asks the amount and books it on that day.
  const asOfDay = await app.page.eval<string>(`const { formatDayMonth } = await import('/src/shared/lib/format.ts')
    return formatDayMonth(${JSON.stringify(missed[0].at)})`)
  await app.at('/automations/journal', { width: 1280 })
  const row = `[...document.querySelectorAll('[data-journal-confirm]')].find((el) =>
    el.textContent.includes('Зарплата Q62') && el.textContent.includes('за ${asOfDay}'))`
  await app.waitFor(`return Boolean(${row})`, 'the question in the journal')
  await app.page.eval(`${row}.click(); return true`)
  await app.waitFor(`${overlays}.includes('automation-confirm')`, 'the «Записать?» dialog')
  await app.type('#automation-confirm-amount', '90000')
  await app.click('[data-automation-yes]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-confirm')`, 'the dialog closes')

  const store = await app.page.eval<string>(`const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    return (${CARD}).id`)
  await app.waitFor(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(salaryId)})`,
    'the booking',
  )
  expect(await booked(app, salaryId)).toEqual([[missed[0].at, '90000', 'salary', store]])
  expect((await questions(app, salaryId)).map(([at]) => at)).toEqual(missed.slice(1).map(({ at }) => at))
})

// Q86 (owner 29.11): «Задним числом…» says the rule's schedule above the list and leads to its edit form.
test('the back-dated run dialog shows the bonus schedule and «Изменить расписание» opens its edit form', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultBonus, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultBonus('Премия Q86', 'rub'), quarterMonth: 2, day: 5, category: 'salary', storeId: card.id, amount: '50000' }
    const made = (await call('create_automation', { input: salaryInput(draft) })).id
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return made`)
  await app.at(`/automations?edit=${id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
  await editorMenu(app, '^Задним числом')
  await app.waitFor(
    `return document.querySelector('[data-backdate-schedule]')?.textContent.includes('По расписанию правила: раз в квартал, 5-го: фев, май, авг, ноя')`,
    'the schedule line',
  )
  await app.click('[data-backdate-edit-schedule]')
  await app.waitFor(
    // Q116: the repeat's editor is its goal form in «Автоматизации».
    `const shown = [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)
    return document.querySelector('[data-automation-editor="edit"]') !== null && !shown.includes('automation-backdate')`,
    'the edit form instead of the dialog',
  )
})
