// The developer vault browser (`/dev/vault`, spec kopek.vault-browser) on the mock: the file card, the tree, a record
// as JSON, the mask, copy, search; then the phone stack (collections → records → record) at 390 and 360 with «Back».
// Nothing may scroll sideways at any width.
import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const CALL = `${URL_OF} const { call } = await import(urlOf('shared/api/ipc.ts'));`
const MASK = '••••••'
/** The mock's secrets (`shared/api/mock/dev-vault.ts`): they must never reach the page. */
const SECRETS = ['mock-api-key', 'mock-api-secret', 'mock-sealing-key', 'mock-var-value']

const has = (app: App, selector: string, what: string) =>
  app.waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, what)
const stage = (app: App, name: string) =>
  app.waitFor(
    `return document.querySelector('[data-vault-browser]')?.dataset.vaultStage === '${name}'`,
    `stage ${name}`,
  )
const count = (app: App, selector: string) =>
  app.page.eval<number>(`return document.querySelectorAll(${JSON.stringify(selector)}).length`)

/** The page and every box around it: nothing wider than its own width. */
async function expectNoSidewaysScroll(app: App, where: string) {
  const wide = await app.page.eval<string[]>(`
    const found = []
    for (let el = document.querySelector('[data-vault-browser]'); el; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1) found.push(el.tagName + '.' + el.className + ' ' + el.scrollWidth + '>' + el.clientWidth)
    }
    const root = document.scrollingElement
    if (root.scrollWidth > root.clientWidth + 1) found.push('document ' + root.scrollWidth + '>' + root.clientWidth)
    return found`)
  expect(wide, `sideways scroll ${where}`).toEqual([])
}

async function expectNoSecrets(app: App) {
  const text = await app.page.eval<string>(`return document.body.innerText`)
  for (const secret of SECRETS) expect(text).not.toContain(secret)
}

/** The clipboard of a headless page refuses writes: keep what the page copies. */
const captureClipboard = (app: App) =>
  app.page.eval(`
    window.__copied = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied.push(text) } },
    })
    return true`)
const lastCopied = (app: App) => app.page.eval<string>(`return window.__copied.at(-1) ?? ''`)

test('desktop: the file card, the tree, a record as JSON, the mask, copy and search', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/settings?section=device')
  await app.click('[data-settings-vault-browser]')
  await has(app, '[data-vault-tree]', 'the tree')
  await captureClipboard(app)

  // The file card: header facts, the lease, the side files by name; the secrets file says its content is never shown.
  expect(await app.text('[data-vault-path-file]')).toContain('mock.wallet')
  expect(await app.text('[data-vault-fact="format"]')).toBe('json · v2')
  expect(await app.text('[data-vault-fact="kdf"]')).toContain('argon2id')
  expect(await app.exists('[data-vault-lease="unreadable"]')).toBe(true)
  expect(await app.text('[data-vault-side-file="secrets"]')).toContain('content never shown')
  expect(await count(app, '[data-vault-side-file]')).toBe(4)

  // Every field of the mock document is one row; a group folds.
  const overview = await app.page.eval<DevVaultOverview>(`${CALL} return await call('dev_vault_overview')`)
  expect(await count(app, '[data-vault-collection]')).toBe(overview.collections.length)
  expect(await app.exists('[data-vault-group="other"]')).toBe(false)
  expect(await app.exists('[data-vault-collection="holdings"] [data-vault-scope="device"]')).toBe(true)
  expect(await app.exists('[data-vault-collection="price_cache"] [data-vault-scope="derived"]')).toBe(true)
  expect(await app.exists('[data-vault-collection="stores"] [data-vault-scope="synced"]')).toBe(true)
  await app.click('[data-vault-group="money"] [data-vault-group-toggle]')
  expect(await app.exists('[data-vault-collection="stores"]')).toBe(false)
  await app.click('[data-vault-group="money"] [data-vault-group-toggle]')

  // A collection opens its records under its row; a record opens as JSON with its path.
  await app.click('[data-vault-collection="stores"]')
  await has(app, '[data-vault-record-row]', 'the records of stores')
  const stores = await app.page.eval<DevRecordsPage>(
    `${CALL} return await call('dev_vault_records', { input: { collection: 'stores', offset: 0, limit: 200, query: null } })`,
  )
  expect(await count(app, '[data-vault-record-row]')).toBe(stores.items.length)
  await app.click('[data-vault-record-row]')
  await has(app, '[data-vault-json]', 'the JSON tree')
  expect(await app.text('[data-vault-path]')).toBe('stores[0]')
  expect(await app.text('[data-vault-crumb-key]')).toBe(stores.items[0].key)
  await app.click('[data-vault-copy-json]')
  const record = await app.page.eval<unknown>(
    `${CALL} return await call('dev_vault_record', { input: { collection: 'stores', index: 0 } })`,
  )
  expect(JSON.parse(await lastCopied(app))).toEqual(record)
  await app.click('[data-json-path="stores[0].name"] [data-json-key]')
  await app.click('[data-vault-copy-path]')
  expect(await lastCopied(app)).toBe('stores[0].name')
  await expectNoSidewaysScroll(app, 'at 1280 with a record')
  await app.screenshot('vault-browser-desktop')

  // A secret collection: positions only, every value masked, nothing to copy but the mask.
  await app.click('[data-vault-collection="attachment_keys"]')
  await app.waitFor(
    `return document.querySelector('[data-vault-record-row]')?.textContent.trim() === '#0'`,
    'a masked row',
  )
  await app.click('[data-vault-record-row]')
  await has(app, '[data-json-masked]', 'masked values')
  expect(await app.exists('[data-vault-masked-note]')).toBe(true)
  expect(await app.exists('[data-vault-json] [data-json-value]')).toBe(false)
  await app.click('[data-vault-copy-json]')
  expect(JSON.parse(await lastCopied(app))).toEqual({ id: MASK, key: MASK })
  await app.click('[data-vault-collection="exchanges"]')
  await has(app, '[data-json-path="exchanges.bybit[0].api_secret"] [data-json-masked]', 'the masked exchange secret')
  await app.click('[data-vault-collection="workflow_vars"]')
  await app.click('[data-vault-record-row]')
  await has(app, '[data-json-path="workflow_vars[0].value"] [data-json-masked]', 'the masked variable value')
  expect(await app.text('[data-json-path="workflow_vars[0].name"] [data-json-value]')).toBe('"rate"')
  await expectNoSecrets(app)
  await app.screenshot('vault-browser-desktop-masked')

  // Search: collection names at once, the records of the picked collection from two characters, then everywhere.
  await app.click('[data-vault-collection="transactions"]')
  await has(app, '[data-vault-record-row]', 'the records of transactions')
  const found = await app.page.eval<DevRecordsPage>(
    `${CALL} return await call('dev_vault_records', { input: { collection: 'transactions', offset: 0, limit: 200, query: 'TOPUP' } })`,
  )
  const all = await app.page.eval<DevRecordsPage>(
    `${CALL} return await call('dev_vault_records', { input: { collection: 'transactions', offset: 0, limit: 200, query: null } })`,
  )
  expect(found.total).toBeGreaterThan(0)
  expect(found.total).toBeLessThan(all.total)
  await app.type('[data-vault-search] input', 'TOPUP')
  await app.waitFor(
    `return document.querySelectorAll('[data-vault-record-row]').length === ${Math.min(found.total, 200)}`,
    'the filtered records',
  )
  expect(await count(app, '[data-vault-collection]')).toBe(1)
  const secret = await app.page.eval<DevRecordsPage>(
    `${CALL} return await call('dev_vault_records', { input: { collection: 'attachment_keys', offset: 0, limit: 200, query: 'mock-sealing' } })`,
  )
  expect(secret.total).toBe(0)
  await app.click('#vault-browser-everywhere')
  await has(app, '[data-vault-hit]', 'hits in all collections')
  expect(await count(app, '[data-vault-hit]')).toBeLessThanOrEqual(50)
  await app.click('[data-vault-hit]')
  await has(app, '[data-vault-json]', 'the record of a hit')
  await expectNoSidewaysScroll(app, 'at 1280 with hits')
  await expectNoSecrets(app)
})

for (const width of [390, 360] as const) {
  test(`phone ${width}: collections, records, record, and Back pops one level`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/dev/vault', { width })
    await stage(app, 'collections')
    await has(app, '[data-vault-tree]', 'the tree')
    expect(await app.exists('[data-vault-record-card]')).toBe(false)
    expect(await app.exists('[data-vault-file-facts]')).toBe(false)
    await expectNoSidewaysScroll(app, `at ${width} on the collections`)
    if (width === 390) await app.screenshot('vault-browser-phone-collections')

    // The file facts live in a bottom sheet.
    await app.click('[data-vault-details]')
    await has(app, '[data-vault-details-sheet] [data-vault-file-facts]', 'the details sheet')
    await expectNoSidewaysScroll(app, `at ${width} with the details sheet`)
    await app.press('Escape')
    await app.waitFor(`return document.querySelector('[data-vault-details-sheet]') === null`, 'the sheet to close')

    await app.click('[data-vault-collection="stores"]')
    await stage(app, 'records')
    await has(app, '[data-vault-record-row]', 'the records')
    expect(await app.exists('[data-vault-tree]')).toBe(false)
    expect(await app.text('[data-vault-stack-title]')).toBe('stores')
    await expectNoSidewaysScroll(app, `at ${width} on the records`)

    await app.click('[data-vault-record-row]')
    await stage(app, 'record')
    await has(app, '[data-vault-json]', 'the JSON tree')
    expect(await app.exists('[data-vault-lists]')).toBe(false)
    expect(await app.text('[data-vault-stack-title]')).toBe('stores[0]')
    await expectNoSidewaysScroll(app, `at ${width} on the record`)
    if (width === 390) await app.screenshot('vault-browser-phone-record')

    // A long masked single: wraps, never scrolls sideways.
    await app.click('[data-vault-back]')
    await stage(app, 'records')
    await app.page.eval(`history.back(); return true`)
    await stage(app, 'collections')
    await app.click('[data-vault-collection="settings"]')
    await stage(app, 'record')
    await has(app, '[data-vault-json]', 'the settings single')
    await expectNoSidewaysScroll(app, `at ${width} on a single`)
    await app.page.eval(`history.back(); return true`)
    await stage(app, 'collections')
    await expectNoSecrets(app)
  })
}
