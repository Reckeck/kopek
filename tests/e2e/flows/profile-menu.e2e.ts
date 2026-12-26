import { expect, test } from '../harness/app'
import type { App, Width } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROUTE_NAME = `${ROUTE}.name`

async function openMenu(app: App, width: Width) {
  await app.at('/', { width })
  await app.click('[data-profile-trigger]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="profile-menu"] [data-profile-item="sync"]') !== null`,
    'the menu rows',
  )
}

const SUBTITLE = (id: string) => `[data-overlay="profile-menu"] [data-profile-item="${id}"] [data-profile-value]`

/** Run one row of the menu that opens a dialog (a layer named by `data-overlay`) in place. */
async function runDialogRow(app: App, width: Width, id: string, overlay: string) {
  await openMenu(app, width)
  await app.click(`[data-overlay="profile-menu"] [data-profile-item="${id}"]`)
  await app.waitFor(`return document.querySelector('[data-overlay="${overlay}"]') !== null`, `${id} → ${overlay}`)
  await app.waitFor(`return !document.querySelector('[data-overlay="profile-menu"]')`, 'the menu closed')
}

const rowIds = (app: App) =>
  app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-overlay="profile-menu"] [data-profile-item]')].map((row) => row.dataset.profileItem)`,
  )

/** Run one row of the menu and wait for the screen it leads to. */
async function runRow(app: App, width: Width, id: string, route: string) {
  await openMenu(app, width)
  await app.click(`[data-overlay="profile-menu"] [data-profile-item="${id}"]`)
  await app.waitFor(`${ROUTE_NAME} === '${route}'`, `${id} → ${route}`)
  await app.waitFor(`return !document.querySelector('[data-overlay="profile-menu"]')`, 'the menu closed')
}

// Q18, Q70: one list; the title is the vault's name, the level under it; a desktop leaves Settings and Lock to its sidebar.
test('a desktop menu: the vault name and level, one row per place, every row leads on', async ({ app }) => {
  await app.unlock()
  await openMenu(app, 1280)
  const title = await app.text('[data-overlay="profile-menu"] h2')
  expect(title).not.toMatch(/\.wallet$/)
  expect(title).toBe('Бюджет')
  await app.waitFor(
    `return /[0-9]/.test(document.querySelector('[data-overlay="profile-menu"] header p')?.textContent ?? '')`,
    'the protection level under the name',
  )
  await app.waitFor(
    `return (document.querySelector('${SUBTITLE('backup')}')?.textContent.trim() ?? '') !== ''`,
    'the last backup',
  )
  const ids = await rowIds(app)
  expect(ids).not.toContain('settings')
  expect(ids).not.toContain('lock')
  expect(ids).not.toContain('transfer')
  expect(ids.filter((id) => id === 'sync')).toHaveLength(1)
  expect(ids).toEqual(expect.arrayContaining(['sync', 'backup', 'tools', 'help']))
  const sizes = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-overlay="profile-menu"] [data-list-row-title]')].map((node) => getComputedStyle(node).fontSize)`,
  )
  expect(new Set(sizes).size).toBe(1)

  expect(ids).not.toContain('rules')
  expect(ids).not.toContain('automations')
  await runRow(app, 1280, 'sync', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.section`)).toBe('sync')
  await runDialogRow(app, 1280, 'tools', 'tools')
})

test('a phone menu lists the board rows; Settings opens the settings page, not the old window', async ({ app }) => {
  await app.unlock()
  await openMenu(app, 390)
  const ids = await rowIds(app)
  expect(ids).toEqual(expect.arrayContaining(['settings', 'sync', 'tools', 'help', 'lock']))
  const groups = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-overlay="profile-menu"] [data-profile-group]')].map((group) => group.dataset.profileGroup + ':' + [...group.querySelectorAll('[data-profile-item]')].map((row) => row.dataset.profileItem).join(','))`,
  )
  expect(groups.map((group) => group.split(':')[0])).toEqual(['sections', 'vault', 'app'])
  expect(groups.flatMap((group) => group.split(':')[1].split(','))).toEqual(ids)
  const tall = await app.page.eval<{ scrolls: boolean; wrapped: boolean }>(
    `const body = document.querySelector('[data-overlay="profile-menu"] [data-dialog-body]') ?? document.querySelector('[data-overlay="profile-menu"]')
    const lines = [...document.querySelectorAll('[data-overlay="profile-menu"] [data-profile-item]')].map((row) => row.getBoundingClientRect().height)
    return { scrolls: body.scrollHeight > body.clientHeight + 1, wrapped: Math.max(...lines) > 48 }`,
  )
  expect(tall).toEqual({ scrolls: false, wrapped: false })
  await runRow(app, 390, 'settings', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.settings ?? null`)).toBe(null)
  await runRow(app, 390, 'sync', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.section`)).toBe('sync')
  await runDialogRow(app, 390, 'tools', 'tools')
  await app.press('Escape')
  await runDialogRow(app, 390, 'help', 'help')
})

test('the backup row saves a copy in place; «Повысить защиту» opens the raise flow below level 3', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(false)
  await openMenu(app, 1280)
  await app.waitFor(
    `return (document.querySelector('${SUBTITLE('backup')}')?.textContent.trim() ?? '') !== ''`,
    'the last backup',
  )
  const before = await app.text(SUBTITLE('backup'))
  await app.click('[data-overlay="profile-menu"] [data-profile-item="backup"]')
  await app.waitFor(
    `return document.querySelector('${SUBTITLE('backup')}')?.textContent.trim() !== ${JSON.stringify(before)}`,
    'the new backup time',
  )
  expect(await app.exists('[data-overlay="profile-menu"]')).toBe(true)
  await app.click('[data-overlay="profile-menu"] [data-profile-item="raise"]')
  await app.waitFor(
    `${ROUTE_NAME} === 'settings' && ${ROUTE.replace('return ', '')}.query.section === 'security'`,
    'the protection section',
  )
  await app.waitFor(`return document.querySelector('[data-settings-raise]') !== null`, 'the raise sheet')
  expect(await app.page.eval(`${ROUTE}.query.raise ?? null`)).toBe(null)
})

test('the phone Lock row asks the vault to lock', async ({ app }) => {
  await app.unlock()
  await openMenu(app, 390)
  // The lock itself is covered by lock-hygiene; here the row only has to call it (a real lock would end the session).
  await app.page.eval(`
    const vault = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('vault')
    window.__lockCalls = 0
    window.__realLock = vault.lock
    vault.lock = async () => { window.__lockCalls += 1 }
    return true`)
  await app.click('[data-overlay="profile-menu"] [data-profile-item="lock"]')
  await app.waitFor(`return window.__lockCalls === 1`, 'the lock call')
  await app.page.eval(`
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('vault').lock = window.__realLock
    return true`)
})

// The tools list (owner, 2026-12-02: pop-ups, not pages): each row closes it and opens its own dialog.
test('«Инструменты» opens the calculator, the converter and the rates as dialogs', async ({ app }) => {
  await app.unlock()
  for (const [tool, overlay] of [
    ['converter', 'converter'],
    ['rates', 'rates'],
    ['calculator', 'calculator'],
  ]) {
    await app.at('/')
    await runDialogRow(app, 1280, 'tools', 'tools')
    await app.click(`[data-tool="${tool}"]`)
    await app.waitFor(`return document.querySelector('[data-overlay="${overlay}"]') !== null`, `${tool} → ${overlay}`)
    await app.waitFor(`return !document.querySelector('[data-overlay="tools"]')`, 'the list closed')
    expect(await app.page.eval(`${ROUTE}.path`)).toBe('/')
  }
})

// A link to a saved scenario has no page now: it opens the calculator over the screen and leaves no `?open=` behind.
test('a link to a calculator scenario opens the calculator dialog', async ({ app }) => {
  await app.unlock()
  await app.at('/?open=scenario:x')
  await app.waitFor(`return document.querySelector('[data-overlay="calculator"]') !== null`, 'the calculator')
  await app.waitFor(`return ${ROUTE.replace('return ', '')}.query.open === undefined`, 'the card address cleared')
})

// Q20: «Курсы» edits the followed list; the coin group shows only with the crypto module on.
test('«Курсы» splits fiat and coins, moves and removes a rate; coins hide without the crypto module', async ({
  app,
}) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/settings')
  await app.click('[data-settings-rates-row]')
  await app.waitFor(
    `return document.querySelector('[data-rates-group="crypto"] [data-rate-row]') !== null`,
    'the coins',
  )
  const codes = (group: string) =>
    app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-rates-group="${group}"] [data-rate-row]')].map((row) => row.dataset.rateRow)`,
    )
  const fiat = await codes('fiat')
  expect(fiat.length).toBeGreaterThan(1)
  expect(await codes('crypto')).toContain('btc')
  const favorites = () =>
    app.page.eval<string[]>(
      `return document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('settings').favoriteCurrencies.map((code) => code.toLowerCase())`,
    )
  // «⋯ › Выше» on the second fiat rate puts it first; the coins keep their places.
  await app.click(`[data-rates-group="fiat"] [data-rate-row="${fiat[1]}"] button`)
  await app.clickText('[role="menuitem"]', '^(Move up|Выше)$')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-rates-group="fiat"] [data-rate-row]')][0]?.dataset.rateRow === ${JSON.stringify(fiat[1])}`,
    'the moved rate on top',
  )
  expect((await favorites()).indexOf(fiat[1])).toBeLessThan((await favorites()).indexOf(fiat[0]))
  await app.click(`[data-rates-group="fiat"] [data-rate-row="${fiat[0]}"] button`)
  await app.clickText('[role="menuitem"]', '^(Remove|Убрать)$')
  await app.waitFor(
    `return !document.querySelector('[data-rates-group="fiat"] [data-rate-row="${fiat[0]}"]')`,
    'the removed rate',
  )
  expect(await favorites()).not.toContain(fiat[0])

  await app.cryptoModule(false)
  await app.waitFor(`return document.querySelector('[data-rates-group="crypto"]') === null`, 'the coins hidden')
})

// Walk-fixes T4: the row label is never cut by the status text; «Забыть» reads as destructive; the backup row answers a tap.
test('the phone menu keeps «Синхронизация и устройства» whole, marks «Забыть» destructive and reports a backup', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await openMenu(app, 360)
  await app.waitFor(
    `return (document.querySelector('${SUBTITLE('backup')}')?.textContent.trim() ?? '') !== ''`,
    'the last backup',
  )
  const cut = await app.page.eval<boolean>(
    `const title = document.querySelector('[data-overlay="profile-menu"] [data-profile-item="sync"] [data-list-row-title]')
    return title.scrollWidth > title.clientWidth`,
  )
  expect(cut).toBe(false)
  await app.waitFor(
    `return document.querySelector('[data-overlay="profile-menu"] [data-profile-item="forget"]') !== null`,
    'the forget row',
  )
  const forget = await app.page.eval<string>(
    `const row = document.querySelector('[data-overlay="profile-menu"] [data-profile-item="forget"]'); return row ? getComputedStyle(row).color : ''`,
  )
  const destructive = await app.page.eval<string>(
    `const probe = document.createElement('span'); probe.className = 'text-destructive'; document.body.append(probe); const color = getComputedStyle(probe).color; probe.remove(); return color`,
  )
  expect(forget).toBe(destructive)
  await app.click('[data-overlay="profile-menu"] [data-profile-item="backup"]')
  await app.waitFor(`return /Сохранено/.test(document.body.textContent)`, 'the backup toast with when and where')
})
