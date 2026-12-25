// Owner 28.11 (boards 849823, 1011412): «Напомнить через неделю» of a debt — the switch of «Напомнить» and the item of
// a debt row's «⋯» make a reminder for seven days from today at 10:00, listed with the upcoming items of Home; switching
// it off, or «Отменить» in the toast, removes it.
import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** Today + 7 days, 10:00 local, as the reminder's `due_at` (an ISO moment). */
const WEEK_DUE = `const now = new Date(); const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 10, 0, 0, 0).toISOString();`
const reminders = (app: App, text: string) =>
  app.page.eval<number>(`${CALL} ${WEEK_DUE}
    return (await call('list_reminders')).filter((row) => row.text.includes(${JSON.stringify(text)}) && row.due_at === due).length`)
const upcoming = (text: string) =>
  `${CALL} return (await call('get_upcoming', { days: 30 })).some((item) => item.kind === 'reminder' && item.title.includes(${JSON.stringify(text)}))`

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

/** A person who owes you on «Балансы»: their row's id. */
async function debtor(app: App): Promise<string> {
  await app.waitFor(`return document.querySelector('[data-debt-row]') !== null`, 'the debt rows')
  return app.page.eval<string>(
    `return [...document.querySelectorAll('[data-debt-row]')].find((node) => /вам должны/.test(node.textContent)).getAttribute('data-debt-row')`,
  )
}

const inAWeek = (name: string) =>
  `${CALL} ${WEEK_DUE} return (await call('list_reminders')).some((row) => row.due_at === due && row.text.includes(${JSON.stringify(name)}))`
const nameOf = (app: App, id: string) =>
  app.page.eval<string>(
    `${CALL} return (await call('list_contacts')).find((contact) => contact.id === '${id}')?.name ?? ''`,
  )

test('«Напомнить мне через неделю» makes a reminder for today + 7 at 10:00; switching it off removes it', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/contacts?view=balances')
  const id = await debtor(app)
  const name = await nameOf(app, id)
  await app.at(`/contacts/${id}`)
  await app.click('[data-contact-remind]')
  await app.click('#people-remind-me')
  await app.waitFor(inAWeek(name), 'the reminder in a week, 10:00')
  await app.waitFor(upcoming(name), 'the reminder among the upcoming items of Home')
  await app.click('#people-remind-me')
  await app.waitFor(`${inAWeek(name).replace('return (await', 'return !(await')}`, 'the reminder removed')
  await app.press('Escape')
})

test('a debt row’s «⋯» has «Напомнить через неделю» for a person who owes you; «Отменить» removes it', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/contacts?view=balances')
  // The toasts of the flow before are gone first: the one of this action is the one to answer.
  await app.waitFor(`return document.querySelector('[data-sonner-toast]') === null`, 'no toasts left', 20000)
  const id = await debtor(app)
  const name = await nameOf(app, id)
  expect(name).not.toBe('')
  await press(app, `[data-debt-row="${id}"] ~ [data-debt-row-more] button[aria-haspopup="menu"]`)
  await app.waitFor(
    `return [...document.querySelectorAll('[role="menuitem"]')].some((el) => /Напомнить через неделю/.test(el.textContent))`,
    'the menu item',
  )
  await app.clickText('[role="menuitem"]', 'Напомнить через неделю')
  await app.waitFor(inAWeek(name), 'the reminder in a week, 10:00')
  expect(await reminders(app, name)).toBe(1)
  const UNDO = `[...document.querySelectorAll('[data-sonner-toast] button[data-action]')].find((el) => /^(Отменить|Undo)$/.test(el.textContent.trim()))`
  // Found and pressed in one step, polled here: the toast is short.
  let undone = false
  for (let step = 0; step < 40 && !undone; step++) {
    undone = await app.page.eval<boolean>(`const undo = ${UNDO}; undo?.click(); return Boolean(undo)`)
    if (!undone) await new Promise((done) => setTimeout(done, 150))
  }
  expect(undone).toBe(true)
  await app.waitFor(`${inAWeek(name).replace('return (await', 'return !(await')}`, 'the reminder undone')
})
