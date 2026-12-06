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
  '/money/operations/day/2026-06-10',
  // Q49: the last pages the backend linked by name, the Operations sub-pages and the wallet's sub-pages.
  '/money/health',
  '/automations/reminders',
  '/automations/sources',
  '/stores',
  '/money/operations/calendar',
  '/money/operations/bonuses',
  '/money/operations/crypto',
  '/stores/s1/history',
  '/stores/s1/statement',
  '/stores/s1/settings',
]

const landOn = (from: string) => `
  await ${ROUTER}.push(${JSON.stringify(from)})
  const route = ${ROUTER}.currentRoute.value
  return { name: route.name, query: { ...route.query } }`

test('the removed pages have no address', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  for (const from of GONE) expect(await app.page.eval(landOn(from)), from).toEqual({ name: 'dashboard', query: {} })
})

test('«Операции» switches between its views in the address (Q49)', async ({ app }) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    await app.at('/money/operations?view=calendar', { width })
    await app.waitFor(`return document.querySelector('[data-tour="calendar-grid"]') !== null`, 'the calendar')
    await app.at('/money/operations?view=bonuses', { width })
    await app.waitFor(`return document.querySelector('[data-tour="bonuses-cashback"]') !== null`, 'the bonuses')
  }
  await app.at('/money/operations?view=calendar', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-ops-views]') !== null`, 'the views switch')
  // The crypto view is the module's: with it hidden the address leads to the module's explain screen (owner, Q17).
  const crypto = await app.page.eval(landOn('/money/operations?view=crypto'))
  if (crypto.name === 'money-operations') {
    await app.waitFor(`return document.querySelector('[data-ops-view="crypto"]') !== null`, 'the crypto operations')
  } else {
    expect(crypto.name).toBe('crypto-module')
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

test('«Платежи» switches between its views in the address', async ({ app }) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    // Budget rework W2: «Платежи» opens on the month's list; the calendar is its second view.
    await app.at('/money/regular', { width })
    await app.waitFor(`return document.querySelector('[data-regular-menu]') !== null`, 'the list first')
    expect(await app.exists('[data-tour="payments-month"]')).toBe(false)
    await app.at('/money/regular?view=calendar', { width })
    await app.waitFor(`return document.querySelector('[data-tour="payments-month"]') !== null`, 'the calendar')
    await app.at('/money/regular?view=utilities', { width })
    await app.waitFor(`return document.querySelector('[data-utilities-page]') !== null`, 'the utilities')
    await app.at('/money/regular?view=reminders', { width })
    await app.waitFor(`return document.querySelector('[data-reminders-soon]') !== null`, 'the reminders')
    // Budget rework W2, revised: no row of tabs for the views. The list and the calendar are an icon toggle; the
    // utilities open from a row of «Ещё» and a chip leads back.
    await app.at('/money/regular', { width })
    await app.waitFor(`return document.querySelector('[data-regular-toggle]') !== null`, 'the toggle')
    expect(await app.exists('[data-regular-views] [role="tablist"]')).toBe(false)
    await app.click('[data-regular-show="calendar"]')
    await app.waitFor(`return location.search === '?view=calendar'`, 'the calendar by the toggle')
    await app.waitFor(`return document.querySelector('[data-tour="payments-month"]') !== null`, 'the calendar')
    await app.click('[data-regular-show="list"]')
    await app.waitFor(`return location.search === ''`, 'the list by the toggle')
    await app.click('[data-regular-link="utilities"]')
    await app.waitFor(`return document.querySelector('[data-utilities-page]') !== null`, 'the utilities by the row')
    expect(await app.exists('[data-regular-toggle]')).toBe(false)
    expect(await app.exists('[data-regular-links]')).toBe(false)
    await app.click('[data-regular-views] [data-back-chip]')
    await app.waitFor(`return document.querySelector('[data-regular-menu]') !== null`, 'back on the list')
    // A phone's «Операции» has no views switch either: a chip leads from a view back to the list.
    await app.at('/money/operations?view=calendar', { width })
    await app.waitFor(`return document.querySelector('[data-tour="calendar-grid"]') !== null`, 'the spending calendar')
    expect(await app.exists('[data-ops-views]')).toBe(width === 1280)
    expect(await app.exists('[data-ops-back] [data-back-chip]')).toBe(width === 390)
  }
})

test('«Автоматизации»: one list, a row opens its editor in the panel, the picker on demand (Q116)', async ({ app }) => {
  await app.unlock()
  await app.at('/automations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-mine-row]') !== null`, 'the automations list')
  expect(await app.exists('[data-automation-editor-panel]')).toBe(false)
  await app.click('[data-mine-row="repeat"] a')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-automation-editor="edit"]') !== null`,
    'the editor panel',
  )
  await app.click('[data-mine-create]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-goal-picker]') !== null`,
    'the picker in the panel',
  )
  await app.at('/automations?lessons=1', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tour="workflow-lessons"] ol') !== null`, 'the lessons sheet')
})
