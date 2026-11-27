import { expect, test } from '../harness/app'
import type { App, Width } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROUTE_NAME = `${ROUTE}.name`

async function openMenu(app: App, width: Width) {
  await app.at('/', { width })
  await app.click('[data-profile-trigger]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="profile-menu"] [data-vault-card]') !== null`,
    'the vault card',
  )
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

// Q18: the vault card on top, then the rows; a desktop leaves Settings and Lock to its sidebar.
test('a desktop menu: the vault card with live facts, no rows the sidebar has, every row leads on', async ({ app }) => {
  await app.unlock()
  await openMenu(app, 1280)
  for (const fact of ['level', 'sync', 'backup']) expect(await app.exists(`[data-vault-fact="${fact}"]`)).toBe(true)
  await app.waitFor(
    `return (document.querySelector('[data-vault-fact="backup"] [data-list-row-subtitle]')?.textContent.trim() ?? '—') !== '—'`,
    'the last backup',
  )
  const ids = await rowIds(app)
  expect(ids).not.toContain('settings')
  expect(ids).not.toContain('lock')
  expect(ids).toEqual(expect.arrayContaining(['rules', 'automations', 'sync', 'tools', 'transfer']))

  await runRow(app, 1280, 'rules', 'money-categories')
  await runRow(app, 1280, 'automations', 'money-regular')
  await runRow(app, 1280, 'sync', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.section`)).toBe('sync')
  await runRow(app, 1280, 'tools', 'tools')
  await runRow(app, 1280, 'transfer', 'settings')
  await app.waitFor(
    `return document.querySelector('[data-overlay="settings-add-device"]') !== null`,
    'the add-device sheet',
  )
  await app.press('Escape')
})

test('a phone menu lists the board rows; Settings opens the settings page, not the old window', async ({ app }) => {
  await app.unlock()
  await openMenu(app, 390)
  const ids = await rowIds(app)
  expect(ids).toEqual(expect.arrayContaining(['settings', 'rules', 'automations', 'sync', 'tools', 'lock']))
  await runRow(app, 390, 'settings', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.settings ?? null`)).toBe(null)
  await runRow(app, 390, 'rules', 'money-categories')
  await runRow(app, 390, 'automations', 'money-regular')
  await runRow(app, 390, 'sync', 'settings')
  expect(await app.page.eval(`${ROUTE}.query.section`)).toBe('sync')
  await runRow(app, 390, 'tools', 'tools')
  await runRow(app, 390, 'transfer', 'settings')
  await app.waitFor(
    `return document.querySelector('[data-overlay="settings-add-device"]') !== null`,
    'the add-device sheet',
  )
})

test('«Сохранить копию» makes a backup; «Повысить» opens the raise flow below level 3', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(false)
  await openMenu(app, 1280)
  const before = await app.text('[data-vault-fact="backup"] [data-list-row-subtitle]')
  await app.click('[data-vault-backup]')
  await app.waitFor(
    `return document.querySelector('[data-vault-fact="backup"] [data-list-row-subtitle]')?.textContent.trim() !== ${JSON.stringify(before)}`,
    'the new backup time',
  )
  await app.click('[data-vault-raise]')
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

// The tools page: each row opens its screen; the old calculator address lands on the new one.
test('«Инструменты» opens the calculator, the converter and the rates; the old calculator link redirects', async ({
  app,
}) => {
  await app.unlock()
  await app.at('/')
  await app.page.eval(
    `const gp = document.querySelector('#app').__vue_app__.config.globalProperties; await gp.$router.push('/money/calculator?scenario=x'); return true`,
  )
  await app.waitFor(`${ROUTE}.path === '/tools/calculator'`, 'the calculator under «Инструменты»')
  expect(await app.page.eval(`${ROUTE}.query.scenario`)).toBe('x')
  for (const [tool, route] of [
    ['converter', 'tools-converter'],
    ['rates', 'settings-rates'],
    ['calculator', 'money-calculator'],
  ]) {
    await app.at('/tools')
    await app.click(`[data-tool="${tool}"]`)
    await app.waitFor(`${ROUTE_NAME} === '${route}'`, `${tool} → ${route}`)
  }
})

// Q20: «Курсы» edits the followed list; the coin group shows only with the crypto module on.
test('«Курсы» splits fiat and coins, moves and removes a rate; coins hide without the crypto module', async ({
  app,
}) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/settings/rates')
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
