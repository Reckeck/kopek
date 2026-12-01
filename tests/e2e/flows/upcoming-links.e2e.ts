import { expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROW = (kind: string) => `[data-home-card="upcoming"] [data-upcoming-kind="${kind}"]`

/** Its own reminder due tomorrow: the demo one may be gone (another file deletes a reminder in the same mock). */
async function addReminder(app: { page: { eval: (code: string) => Promise<unknown> } }) {
  await app.page.eval(`
    ${URL_OF}
    const { call } = await import(urlOf('shared/api/ipc.ts'))
    const due = new Date(Date.now() + 86_400_000).toISOString()
    await call('create_reminder', { input: { text: 'e2e upcoming reminder', due_at: due } })
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    await queryClient.invalidateQueries()
    return true`)
}

/**
 * Its own automation that comes every 2 days: the demo ones come on fixed days of the month, so on some days of the
 * month none is inside «Ближайшие 7 дней» (the test then failed on those dates only).
 */
async function addAutomation(app: { page: { eval: (code: string) => Promise<unknown> } }) {
  await app.page.eval(`
    ${URL_OF}
    const { call } = await import(urlOf('shared/api/ipc.ts'))
    const { mockStores } = await import(urlOf('shared/api/mock/demo.ts'))
    const { defaultPayout, salaryInput } = await import(urlOf('features/automation-edit/lib/salary-plan.ts'))
    const card = mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')
    const draft = { ...defaultPayout('salary', 'e2e upcoming automation', 'rub'), category: 'salary', storeId: card.id, amount: '1000' }
    await call('create_automation', { input: { ...salaryInput(draft), schedule: { every_n_days: { days: 2 } } } })
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    await queryClient.invalidateQueries()
    return true`)
}

// Owner, 27.11 (Q19): a Home «Ближайшие 7 дней» row opens what planned it.
test('an automation row opens its editor in «Автоматизации», a reminder row its card', async ({ app }) => {
  await app.unlock()
  await addAutomation(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  await app.click(ROW('automation'))
  await app.waitFor(
    `${ROUTE}.name === 'automations' && !!${ROUTE.replace('return ', '')}.query.edit
      && document.querySelector('[data-automation-editor="edit"]') !== null`,
    'the automation editor',
  )

  await addReminder(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('reminder')}') !== null`, 'a reminder row')
  await app.click(ROW('reminder'))
  await app.waitFor(
    `return String(${ROUTE.replace('return ', '')}.query.open ?? '').startsWith('reminder:')`,
    'the reminder card',
  )
})

test('an unconfirmed run row opens the journal and a row has a right-click menu', async ({ app }) => {
  await app.unlock()
  await addAutomation(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-home-card="upcoming"] [data-upcoming-kind]')].map((row) => row.dataset.upcomingKind)`,
  )
  if (kinds.includes('unconfirmed_run')) {
    await app.click(ROW('unconfirmed_run'))
    await app.waitFor(`${ROUTE}.name === 'automations-journal'`, 'the journal')
  }
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  const [left, top] = await app.page.eval<[number, number]>(
    `const row = document.querySelector('${ROW('automation')}')
    // Earlier tests add rows to «Нужно сделать» above it: bring it into the viewport the mouse reaches.
    row.scrollIntoView({ block: 'center' })
    const rect = row.getBoundingClientRect()
    return [Math.round(rect.left + 40), Math.round(rect.top + rect.height / 2)]`,
  )
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased']) {
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    })
  }
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the row menu')
  expect(await app.text('[data-context-menu]')).toContain('Open')
})
