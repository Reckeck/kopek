import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

/**
 * In-page entry points, batch 3 (spec app-levels D2, D7): at the simple level with the modules off an account page
 * offers no automation to create, a contact no bank details to add and no event to start, Settings no theme import or
 * editor and no «Налоги» / «Документы», a new account no «Имущество»; what already exists stays (a business account,
 * a contact's details); backups stay; the advanced level and the modules bring every entry back.
 */
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`
      ${URL_OF}
      const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
      await useSettingsStore().updateVault({ ui_level: 'advanced', business_module_off: false, property_module_off: false })
      return true`)
  } finally {
    await app.close()
  }
})

async function setAreas(app: App, simple: boolean) {
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault(${JSON.stringify({
      ui_level: simple ? 'simple' : 'advanced',
      business_module_off: simple,
      property_module_off: simple,
    })})
    return true`)
}

const present = (app: App, selector: string) =>
  app.page.eval<boolean>(`return document.querySelector('${selector}') !== null`)

test('Settings: no theme import or editor, no «Налоги» or «Документы» at the simple level; backups stay', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await setAreas(app, true)
  await app.at('/settings', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-section]') !== null`, 'the sections')
  const sections = () =>
    app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-settings-section]')].map((link) => new URL(link.href).searchParams.get('section'))`,
    )
  expect(await sections()).not.toContain('taxes')
  expect(await sections()).not.toContain('documents')
  expect(await sections()).toContain('vault')

  await app.at('/settings?section=taxes', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-page]') !== null`, 'the page')
  expect(await present(app, '[data-settings-tax-regime]')).toBe(false)

  await app.at('/settings?section=backups', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-settings-backups]') !== null`, 'the backups')

  await app.at('/settings', { width: 1280 })
  await app.click('[data-tour="settings-theme"]')
  await app.waitFor(`return document.querySelector('[data-theme-reset]') !== null`, 'the theme sheet')
  expect(await present(app, '[data-theme-edit]')).toBe(false)
  expect(await present(app, '[data-theme-import]')).toBe(false)
  expect(await present(app, '[role="radio"]')).toBe(true)

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-theme-import]') !== null`, 'the import again')
  expect(await present(app, '[data-theme-edit]')).toBe(true)
  await app.press('Escape')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-settings-section]')].some((link) => link.href.includes('section=taxes'))`,
    '«Налоги» again',
  )
})

test('Account page: no automation to create at the simple level; the advanced level brings it back', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'B3 Карта', opening: { asset: ${RUB}, amount: '100' } } })
    ${REFRESH}
    return store.id`)
  await setAreas(app, true)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-balance]') !== null`, 'the account')
  expect(await present(app, '[data-account-automations-create]')).toBe(false)
  expect(await present(app, '[data-account-automations-all]')).toBe(false)

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-account-automations-create]') !== null`, 'the entry again')
})

test('Business account at the simple level: still visible, no mark or hold card; back to advanced restores them', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'B3 Точка', opening: { asset: ${RUB}, amount: '100000' } } })
    await call('set_store_business', { id: store.id, business: true })
    ${REFRESH}
    return store.id`)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-business-badge]') !== null`, 'the badge')

  await setAreas(app, true)
  await app.waitFor(`return document.querySelector('[data-business-badge]') === null`, 'no badge')
  expect(await app.text('[data-account-balance]')).toContain('B3 Точка')
  expect(await present(app, '[data-business-reserve]')).toBe(false)
  expect(await present(app, '[data-account-1c]')).toBe(false)

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-business-badge]') !== null`, 'the badge again')
  expect(await present(app, '[data-account-1c]')).toBe(true)
})

test('New account: no «Имущество» without the module; it comes back with it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setAreas(app, true)
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.waitFor(`return document.querySelector('[data-new-account-kind="card"]') !== null`, 'the kinds')
  expect(await present(app, '[data-new-account-kind="property"]')).toBe(false)
  expect(await present(app, '[data-new-account-kind="loan"]')).toBe(true)

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-new-account-kind="property"]') !== null`, 'property again')
})

test('Contacts: no bank details or event to add at the simple level; existing details and events stay', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const ids = await app.page.eval<{ bare: string; full: string }>(`${CALL}
    const draft = (name, accounts) => ({ name, kind: 'person', note: '', accounts, group: '', tags: [] })
    const bare = await call('create_contact', { input: draft('B3 Без реквизитов', []) })
    const full = await call('create_contact', { input: draft('B3 С реквизитами', [
      { id: '', group: null, label: 'Основной', kind: 'phone', value: '+7 900 000-00-00', currency: null, network: null, active: true }]) })
    ${REFRESH}
    return { bare: bare.id, full: full.id }`)
  await setAreas(app, true)

  await app.at(`/contacts/${ids.bare}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-contact-page]') !== null`, 'the contact')
  expect(await present(app, '[data-contact-requisites-card]')).toBe(false)

  await app.at(`/contacts/${ids.full}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-contact-requisites-card]') !== null`, 'the existing details')

  await app.at('/contacts', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-people-new-contact]') !== null`, 'the people page')
  expect(await present(app, '[data-people-new-event]')).toBe(false)
  expect(await present(app, '[data-people-all]')).toBe(false)
  expect(await present(app, '[data-people-events-first]')).toBe(false)
  await app.click('[data-people-new-contact]')
  await app.waitFor(`return document.querySelector('[data-contact-save]') !== null`, 'the editor')
  expect(await present(app, '[data-contact-add-requisite]')).toBe(false)
  await app.press('Escape')

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-people-new-event]') !== null`, 'the event entry again')
  await app.at(`/contacts/${ids.bare}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-contact-requisites-card]') !== null`, 'the card again')
})

test('Budget at the simple level: «Новый автоплатёж» in «Регулярные» creates a regular payment in place', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await setAreas(app, true)
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="regular"]') !== null`, 'the regular button')
  await app.click('[data-bar="regular"]')
  await app.waitFor(`return document.querySelector('[data-regular-new]') !== null`, 'the regular menu')
  await app.click('[data-regular-new]')
  const PANEL = '[data-goal="regular"]'
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-kind]') !== null`, 'the regular form')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')

  await app.type('#goal-regular-amount', '77')
  await app.click(`${PANEL} [data-category-strip] button`)
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} const list = await call('list_automations'); return list.some((item) => item.name === ${JSON.stringify(name)})`,
    'the regular payment saved',
  )
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')
  await app.click('[data-bar="regular"]')
  await app.waitFor(`return document.querySelector('[data-regular-item]') !== null`, 'the payment in the menu')
})

test('Settings › sources: own data sources leave the simple level; the consent switches stay', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setAreas(app, true)
  await app.at('/settings?section=sources', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-settings-own-sources]') !== null`,
    'the existing sources stay (D2)',
  )
  await app.page.eval(`${CALL}
    for (const view of await call('datasources_list')) await call('datasource_delete', { id: view.source.id })
    ${REFRESH}
    return true`)
  await app.waitFor(`return document.querySelector('[data-settings-own-sources-pending]') === null`, 'decided')
  expect(await present(app, '[data-settings-own-sources]')).toBe(false)
  expect(await present(app, '[data-tour="settings-sources"]')).toBe(true)

  await setAreas(app, false)
  await app.waitFor(`return document.querySelector('[data-settings-own-sources]') !== null`, 'own sources again')
})
