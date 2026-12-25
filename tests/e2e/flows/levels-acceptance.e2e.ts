import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'
import { reveal } from '../harness/review'
import { URL_OF } from '../harness/in-page'

/**
 * Acceptance 1-5 of spec app-levels, end to end on the mock: a simple vault with no module ticked shows none of the
 * advanced entry points (1); the switch changes nothing in the data (2); the existing advanced vault keeps everything
 * (3); what was made at the advanced level stays visible at the simple one (4); a hidden route explains itself (5).
 * The create wizard writing the answer is `levels-setup`; here the vault has already answered «Простой», no ticks.
 */
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const ROUTE_NAME = `return document.querySelector('#app').__vue_app__.config.globalProperties.$route.name`
const QUICK = '[data-overlay="quick-add"]'
const AUTOMATIONS_ROW = '[data-mandatory-automations]'

type Areas = { ui_level: 'simple' | 'advanced'; business_module_off: boolean; property_module_off: boolean }
const SIMPLE_NO_MODULES: Areas = { ui_level: 'simple', business_module_off: true, property_module_off: true }
const ADVANCED_ALL: Areas = { ui_level: 'advanced', business_module_off: false, property_module_off: false }

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`
      ${URL_OF} ${REFRESH}
      const { quickAddOpen } = await import(urlOf('shared/lib/quick-add.ts'))
      quickAddOpen.value = false
      const { mockEnvelopes } = await import(urlOf('shared/api/mock/catalog.ts'))
      mockEnvelopes.length = 0
      const { mockStores } = await import(urlOf('shared/api/mock/demo.ts'))
      for (const store of mockStores) delete store.cashback
      const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
      await useSettingsStore().updateVault(${JSON.stringify(ADVANCED_ALL)})
      return true`)
  } finally {
    await app.close()
  }
})

async function setAreas(app: App, areas: Areas) {
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault(${JSON.stringify(areas)})
    return true`)
}

const present = (app: App, selector: string) => app.exists(selector)

async function openPlan(app: App) {
  await app.page.eval(
    `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/money?sheet=plan'); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-budget-plan] [data-plan-set-aside]') !== null`,
    'the plan sheet',
  )
}

/** «Копилки» opened from the plan: the «Без цели» button (envelopes) follows the level. */
async function openPots(app: App) {
  await app.click('[data-plan-pots-open]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-goals"] [data-pot-new]') !== null`,
    '«Копилки»',
  )
}
async function closePots(app: App) {
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-goals"]') === null`, '«Копилки» closed')
}

async function paletteTitles(app: App, query: string): Promise<string[]> {
  await app.click('[data-command-palette-trigger]')
  await app.waitFor(`return document.querySelector('[data-command-palette]') !== null`, 'the palette')
  await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
  await app.page.send('Input.insertText', { text: query })
  await app.waitFor(
    `const palette = document.querySelector('[data-command-palette]')
     return palette.querySelector('[data-palette-row]') !== null || /Nothing found/.test(palette.textContent)`,
    'the rows or «Nothing found»',
  )
  const titles = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-command-palette] [data-palette-page] [data-palette-row-title]')].map((row) => row.textContent.trim())`,
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-command-palette]') === null`, 'the palette closed')
  return titles
}

const paletteHas = async (app: App, query: string, title: RegExp) =>
  (await paletteTitles(app, query)).some((entry) => title.test(entry))

/** The ids of the operation views the switch of «Операции» offers. */
const opsTabs = (app: App) =>
  app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-ops-views] [role="tab"]')].map((tab) => tab.textContent.trim().toLowerCase())`,
  )

async function moreHas(app: App, selector: string): Promise<boolean> {
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-more"]') !== null`, 'the «Ещё» sheet')
  const has = await app.exists(selector)
  await app.clickText('[data-overlay="quick-more"] button', '^(Закрыть|Close)$')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-more"]') === null`, 'the sheet closed')
  return has
}

async function closeQuickAdd(app: App) {
  await app.page.eval(`${URL_OF}
    const { quickAddOpen } = await import(urlOf('shared/lib/quick-add.ts'))
    quickAddOpen.value = false
    return true`)
  await app.waitFor(`return document.querySelector('${QUICK}') === null`, 'Quick add closed')
}

/** The vault as the backend dumps it, without the three fields the switch writes. */
async function snapshot(app: App): Promise<unknown> {
  return app.page.eval(`${CALL}
    const doc = JSON.parse((await call('dev_dump_vault')).json)
    for (const field of ['ui_level', 'business_module_off', 'property_module_off']) delete doc.settings[field]
    return doc`)
}

async function openSettingsPanel(app: App) {
  await app.at('/settings?section=modules', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-level-card="advanced"]') !== null`, 'Level and modules')
}

async function pickLevel(app: App, level: 'simple' | 'advanced') {
  await app.click(`[data-level-card="${level}"]`)
  await app.waitFor(
    `return document.querySelector('[data-level-card="${level}"]').dataset.state === 'checked'`,
    `${level} chosen`,
  )
}

test('1: a simple vault with no module ticked has none of the advanced entry points', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.page.eval(`${URL_OF} ${REFRESH}
    const { mockEnvelopes } = await import(urlOf('shared/api/mock/catalog.ts'))
    mockEnvelopes.length = 0
    return true`)
  await setAreas(app, SIMPLE_NO_MODULES)

  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-home-tile="today"]') !== null`, 'Home')
  await app.at('/money', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-month-block="mandatory"]') !== null`,
    'the mandatory payments',
  )
  expect(await app.exists(AUTOMATIONS_ROW)).toBe(false)
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-home-tile="today"]') !== null`, 'Home')
  expect(await present(app, '[data-home-card="forecast"]')).toBe(false)
  expect(await present(app, '[data-home-card="taxes"]')).toBe(false)
  expect(await present(app, '[data-home-tile="low"]')).toBe(false)

  await app.at('/money/review', { width: 1280 })
  await reveal(app, '[data-review-capital] [data-review-capital-figures]', 'the review capital')
  expect(await present(app, '[data-review-taxes-board]')).toBe(false)
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head')
  await openPlan(app)
  expect(await present(app, '[data-savings-share]')).toBe(true)
  expect(await present(app, '[data-plan-carry]')).toBe(false)
  await openPots(app)
  expect(await present(app, '[data-pot-plain]')).toBe(false)
  await closePots(app)
  await app.press('Escape')

  await app.at('/money/operations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-select]') !== null`, 'the operations')
  const tabs = await opsTabs(app)
  expect(tabs.some((tab) => /taxes|bonuses/.test(tab))).toBe(false)

  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${QUICK} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.type('#quick-amount', '36')
  await app.waitFor(`return document.querySelector('${QUICK} [data-quick-more]') !== null`, 'the «Ещё» chip')
  expect(await moreHas(app, '#quick-fee')).toBe(false)
  expect(await moreHas(app, '#quick-note')).toBe(true)
  expect(await present(app, `${QUICK} [data-tour="quick-period"]`)).toBe(false)
  await closeQuickAdd(app)

  await app.at('/contacts?view=balances', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-people-new-contact]') !== null`, 'People')
  expect(await present(app, '[data-people-new-event]')).toBe(false)

  await app.at('/settings', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-section]') !== null`, 'Settings')
  const sections = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-settings-section]')].map((link) => new URL(link.href).searchParams.get('section'))`,
  )
  expect(sections).not.toContain('taxes')
  expect(sections).not.toContain('documents')
  expect(sections).toContain('vault')
  expect(sections).toContain('modules')

  await app.at('/', { width: 1280 })
  expect(await paletteHas(app, 'Automations', /^automations$/i)).toBe(false)
  expect(await paletteHas(app, 'Taxes', /^taxes$/i)).toBe(false)
  expect(await paletteHas(app, 'Documents', /^documents$/i)).toBe(false)
  expect((await paletteTitles(app, 'Calendar')).length).toBeGreaterThan(0)
})

test('5: a hidden route shows the explain screen with the switch, and there is no redirect', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await setAreas(app, SIMPLE_NO_MODULES)
  await app.at('/', { width: 1280 })
  for (const hidden of ['/automations', '/money/taxes', '/documents']) {
    await app.page.eval(
      `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('${hidden}'); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-area-off]') !== null`, `the explain screen of ${hidden}`)
    expect(await app.page.eval<string>(ROUTE_NAME)).toBe('area-off')
    expect(await present(app, '[data-area-off-action]')).toBe(true)
  }
  await app.click('[data-area-off-action]')
  await app.waitFor(`${ROUTE_NAME} === 'documents'`, 'the area on, back on the address asked for')
})

test('2: switching to advanced and back leaves the vault data equal', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await setAreas(app, SIMPLE_NO_MODULES)
  const before = await snapshot(app)
  expect(before).toBeTruthy()

  await openSettingsPanel(app)
  await pickLevel(app, 'advanced')
  expect(await snapshot(app)).toEqual(before)
  await app.click('#settings-module-business')
  await app.waitFor(
    `return document.querySelector('#settings-module-business').dataset.state === 'checked'`,
    'Business on',
  )
  expect(await snapshot(app)).toEqual(before)
  await app.click('#settings-module-business')
  await app.waitFor(
    `return document.querySelector('#settings-module-business').dataset.state === 'unchecked'`,
    'Business off',
  )
  await pickLevel(app, 'simple')
  expect(await snapshot(app)).toEqual(before)
})

test('3: the existing vault (advanced, modules on) keeps every entry point', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  expect(
    await app.page.eval(`
      ${URL_OF}
      const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
      const { ui_level, business_module_off, property_module_off } = useSettingsStore().vault
      return { ui_level, business_module_off, property_module_off }`),
  ).toEqual(ADVANCED_ALL)

  await app.at('/money', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${AUTOMATIONS_ROW}') !== null`,
    'Automations under the mandatory payments',
  )
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-home-card="forecast"]') !== null`, 'the forecast')
  expect(await paletteHas(app, 'Automations', /^automations$/i)).toBe(true)
  expect(await paletteHas(app, 'Taxes', /^taxes$/i)).toBe(true)

  await app.at('/money/operations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-select]') !== null`, 'the operations')
  const tabs = await opsTabs(app)
  expect(tabs.some((tab) => /taxes/.test(tab))).toBe(true)
  expect(tabs.some((tab) => /bonuses/.test(tab))).toBe(true)

  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head')
  await openPlan(app)
  expect(await present(app, '[data-plan-carry]')).toBe(true)
  await app.press('Escape')

  await app.at('/settings', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-section]') !== null`, 'Settings')
  const sections = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-settings-section]')].map((link) => new URL(link.href).searchParams.get('section'))`,
  )
  expect(sections).toContain('taxes')
  expect(sections).toContain('documents')
  expect(
    await app.page.eval<number>(
      `${CALL} return (await call('list_stores')).length + (await call('list_contacts')).length`,
    ),
  ).toBeGreaterThan(0)
})

test('4: an envelope, a cashback rule and a utility made at advanced stay visible at simple', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const made = await app.page.eval<{ bankId: string; propertyId: string; utility: string }>(`
    ${URL_OF} ${CALL}
    const { mockStores } = await import(urlOf('shared/api/mock/demo.ts'))
    const card = mockStores.find((store) => store.name === 'Карта RUB')
    await call('create_envelope', { input: { store_id: card.id, name: 'Отпуск', asset: ${RUB}, target: null, goal_id: null } })
    const bank = mockStores.find((store) => store.kind === 'bank' && !store.parent_id)
    bank.cashback = { percent: '5', excluded_categories: [], delay_days: 30 }
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    await call('create_utility_item', { input: {
      name: 'Уровни свет', active: true, kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: [] } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    ${REFRESH}
    return { bankId: bank.id, propertyId: property.id, utility: 'Уровни свет' }`)

  await openSettingsPanel(app)
  await pickLevel(app, 'simple')

  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head')
  await openPlan(app)
  await openPots(app)
  await app.waitFor(
    `return document.querySelector('[data-pot-plain]') !== null`,
    'the envelopes pot button of the plan',
  )
  await closePots(app)
  await app.press('Escape')

  await app.at(`/stores/${made.bankId}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-cashback]') !== null`, 'the cashback card')
  await app.waitFor(`return document.querySelector('[data-cashback-percent]') !== null`, 'the cashback rule')

  await app.at('/money/upcoming?view=utilities', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-utilities-page] [data-tour="utilities-bill"]') !== null`,
    'the utility bill on the utilities view',
  )
  expect(
    await app.page.eval<boolean>(
      `${CALL} return (await call('list_utility_items')).some((item) => item.name === '${made.utility}')`,
    ),
  ).toBe(true)
})
