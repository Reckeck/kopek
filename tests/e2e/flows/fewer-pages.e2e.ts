import { expect, test } from '../harness/app'

const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`

/** The pages Q33 removed (owner, 28.11: no redirects): their addresses are unknown now and fall to the home page. */
const GONE = [
  '/money/month',
  '/money/plan',
  '/money/wealth',
  '/money/investments',
  '/money/regular/calendar',
  '/money/regular/utilities',
  '/automations/workflows',
  '/automations/templates',
  '/settings/security',
  '/settings/backups',
  '/settings/sync',
  '/settings/sync/history',
  '/settings/notifications',
  '/settings/sources',
  '/transactions/day/2026-06-10',
]

/** Names the backend's notices link to (`crates/base/src/routes.rs`): they stay, landing on the page that holds them. */
const BACKEND: [from: string, name: string, query: Record<string, string>][] = [
  ['/money/health', 'money', {}],
  ['/automations/reminders', 'money-regular', { view: 'reminders' }],
  ['/automations/sources', 'settings', { section: 'sources' }],
  ['/stores', 'money-wealth', {}],
]

const landOn = (from: string) => `
  await ${ROUTER}.push(${JSON.stringify(from)})
  const route = ${ROUTER}.currentRoute.value
  return { name: route.name, query: { ...route.query } }`

test('the removed pages have no address; the backend-linked names land on their page', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  for (const from of GONE) expect(await app.page.eval(landOn(from)), from).toEqual({ name: 'dashboard', query: {} })
  for (const [from, name, query] of BACKEND) {
    expect(await app.page.eval(landOn(from)), from).toEqual({ name, query: expect.objectContaining(query) })
  }
})

test('a phone opens a settings section alone, titled by it', async ({ app }) => {
  await app.unlock()
  await app.at('/settings?section=backups', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-settings-backups]') !== null`, 'the backups section')
  expect(await app.exists('[data-tour="settings-vault"]')).toBe(false)
  await app.at('/settings', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tour="settings-vault"]') !== null`, 'the settings cards')
})

test('the data sources of rules live in Settings › «Источники данных»', async ({ app }) => {
  await app.unlock()
  await app.at('/settings?section=sources', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-settings-own-sources] [data-sources-page]') !== null`,
    'the own sources',
  )
  expect(await app.exists('[data-settings-sources]')).toBe(true)
})

test('«Регулярные» switches between its views in the address', async ({ app }) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    await app.at('/money/regular', { width })
    await app.waitFor(`return document.querySelector('[data-regular-page]') !== null`, 'the payments list')
    await app.at('/money/regular?view=calendar', { width })
    await app.waitFor(`return document.querySelector('[data-tour="payments-month"]') !== null`, 'the calendar')
    await app.at('/money/regular?view=utilities', { width })
    await app.waitFor(`return document.querySelector('[data-utilities-page]') !== null`, 'the utilities')
    await app.at('/money/regular?view=reminders', { width })
    await app.waitFor(`return document.querySelector('[data-reminders-soon]') !== null`, 'the reminders')
  }
})

test('«Правила и схемы»: one list, a row opens its card in the panel, the builder only on demand', async ({ app }) => {
  await app.unlock()
  await app.at('/automations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-mine-row]') !== null`, 'the automations list')
  expect(await app.exists('[data-rule-panel]')).toBe(false)
  await app.click('[data-mine-row="scheme"] a')
  await app.waitFor(
    `return document.querySelector('[data-detail-panel][data-automation-card] [data-automation-hero]') !== null`,
    'the card panel',
  )
  await app.click('[data-mine-create]')
  await app.waitFor(`return document.querySelector('[data-rule-panel]') !== null`, 'the builder in the panel')
  await app.click('[data-mine-templates]')
  await app.waitFor(`return document.querySelector('[data-templates-page]') !== null`, 'the templates sheet')
  await app.press('Escape')
  await app.at('/automations', { width: 390 })
  await app.click('[data-mine-lessons]')
  await app.waitFor(`return document.querySelector('[data-tour="workflow-lessons"] ol') !== null`, 'the lessons sheet')
})
