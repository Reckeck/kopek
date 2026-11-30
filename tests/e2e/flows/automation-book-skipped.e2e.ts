import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const CARD = `['Карта RUB'].map((name) => mockStores.find((store) => store.name === name))[0]
  ?? mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')`
const DEMO = `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts');`

// Q123 (owner 30.11): «20 октября стоит пропущенная операция из автоматизации, как мне её повторно запустить?» — a
// repeat on the 20th answered «нет» shows «Записать» in the journal; it books the operation on that very day, the row
// reads «записано позже» and «Отменить» puts the run back to skipped. Shots: q123 1280 + 390 dark.
test('a skipped run is recorded from the journal on its own day and undone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [id, day] = await app.page.eval<[string, string]>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultPayout('salary', 'Зарплата Q123', 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
    const made = (await call('create_automation', { input: { ...salaryInput(draft), schedule: { monthly: { day: 20 } } } })).id
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id: made, from } })
    const twentieth = missed.find((entry) => entry.date.endsWith('-20'))
    const report = await call('run_workflow_as_of', { input: { id: made, at: twentieth.at } })
    const wait = (await call('list_workflow_waits')).find((entry) => entry.run_id === report.run.id)
    await call('answer_workflow_wait', { input: { id: wait.id, yes: false } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return [made, twentieth.date]`)
  const booked = `${DEMO} return mockTransactions.filter((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})
    .map((tx) => tx.topup.meta.timestamp)`

  await app.at('/automations/journal', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-book-skipped]') !== null`, '«Записать» on the skipped run')
  expect(await app.page.eval<string[]>(booked)).toEqual([])
  await app.click('[data-book-skipped]')
  // A salary's amount differs every time: the small sheet asks it, then books at once (no «Записать?» first).
  await app.waitFor(`return document.querySelector('[data-book-skipped-amount]') !== null`, 'the amount sheet')
  await app.type('[data-book-skipped-amount]', '91000')
  await app.clickText('[data-overlay="book-skipped"] button', '^Записать$')
  await app.waitFor(
    `${DEMO} return mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})`,
    'the operation',
  )
  const stamps = await app.page.eval<string[]>(booked)
  expect(stamps).toHaveLength(1)
  const amount = `${DEMO} return mockTransactions.find((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})?.topup.amount`
  expect(await app.page.eval<string>(amount)).toBe('91000')
  const local = await app.page.eval<string>(`const at = new Date(${JSON.stringify(stamps[0])})
    return at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0')`)
  expect(local).toBe(day)
  await app.waitFor(
    `return [...document.querySelectorAll('[data-journal-row="done"]')].some((row) => row.textContent.includes('записано позже'))`,
    'the row says «записано позже»',
  )
  expect(await app.exists('[data-book-skipped]')).toBe(false)

  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(
    `${DEMO} return !mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})`,
    'the operation gone',
  )
  await app.waitFor(
    `return document.querySelector('[data-book-skipped]') !== null`,
    '«Записать» back on the skipped run',
  )
})

/** A real right click (the browser sends `contextmenu`) in the middle of the first element matching `selector`. */
async function rightClick(app: App, selector: string) {
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + Math.min(rect.width / 2, 160)), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    })
}

/** Marks the journal row of `name` with `data-q123-row` (the row's own button) for the selectors. */
const markRow = (
  name: string,
) => `document.querySelectorAll('[data-q123-row]').forEach((el) => el.removeAttribute('data-q123-row'))
  const entry = [...document.querySelectorAll('[data-journal-entry]')].find((el) => el.textContent.includes(${JSON.stringify(name)}))
  entry?.querySelector('[data-journal-row]')?.setAttribute('data-q123-row', '')
  return entry?.querySelector('[data-journal-row]')?.dataset.journalRow ?? ''`

// Q123 (owner 30.11): «Элементы журнала не имеют действий правой кнопкой мыши» — a right click on a skipped run lists
// «Записать» and «Открыть автоматизацию»; «Записать» from the menu books it. On a phone «⋯» gives the same actions:
// «Отменить запись» deletes the operation and the run reads skipped again.
test('a journal row has its actions on a right click and under «⋯» on a phone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const name = 'Аванс Q123'
  await app.page.eval(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultPayout('salary', ${JSON.stringify(name)}, 'rub'), category: 'salary', storeId: card.id, amount: '78000' }
    const made = (await call('create_automation', { input: { ...salaryInput(draft), schedule: { monthly: { day: 20 } } } })).id
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id: made, from } })
    const twentieth = missed.find((entry) => entry.date.endsWith('-20'))
    const report = await call('run_workflow_as_of', { input: { id: made, at: twentieth.at } })
    const wait = (await call('list_workflow_waits')).find((entry) => entry.run_id === report.run.id)
    await call('answer_workflow_wait', { input: { id: wait.id, yes: false } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)

  await app.at('/automations/journal', { width: 1280 })
  await app.waitFor(`return ${JSON.stringify('skipped')} === (() => { ${markRow(name)} })()`, 'the skipped row')
  await rightClick(app, '[data-q123-row]')
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the run menu')
  const items = await app.text('[data-context-menu]')
  expect(items).toContain('Записать')
  expect(items).toContain('Открыть автоматизацию')
  expect(items).not.toContain('Открыть в журнале')
  await app.clickText('[data-context-menu] [role="menuitem"]', '^Записать$')
  await app.waitFor(`return document.querySelector('[data-book-skipped-amount]') !== null`, 'the amount sheet')
  await app.type('[data-book-skipped-amount]', '78261.22')
  await app.clickText('[data-overlay="book-skipped"] button', '^Записать$')
  await app.waitFor(`return (() => { ${markRow(name)} })() === 'done'`, 'the row booked')

  await app.viewport(390)
  await app.waitFor(
    `return (() => { ${markRow(name)} })() === 'done' && document.querySelector('[data-journal-entry] [aria-label="Действия с запуском"]') !== null`,
    '«⋯» on a phone',
  )
  await app.page.eval(`const entry = [...document.querySelectorAll('[data-journal-entry]')].find((el) => el.textContent.includes(${JSON.stringify(name)}))
    entry.querySelector('[aria-label="Действия с запуском"]').click()
    return true`)
  await app.waitFor(`return document.querySelector('[data-action-sheet]') !== null`, 'the actions sheet')
  const sheet = await app.text('[data-action-sheet]')
  expect(sheet).toContain('Открыть операцию')
  await app.clickText('[data-action-sheet] button', 'Отменить запись')
  await app.waitFor(`return (() => { ${markRow(name)} })() === 'skipped'`, 'the run skipped again')
})
