import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const CARD = `document.querySelector('[data-exchange-card]')`
const DIALOG = `document.querySelector('[data-overlay="exchange-key"]')`
const WIDTHS = [1280, 390] as const

/** The demo's Bybit wallet, with a clean key: the mock keeps one key status for the whole page. */
async function bybitWallet(app: App): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const wallet = (await call('list_stores')).find((store) => store.kind === 'exchange' && !store.parent_id)
    const status = await call('exchange_key_status', { input: { store_id: wallet.id } })
    if (status.configured) await call('clear_exchange_key', { input: { store_id: wallet.id } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return wallet.id`)
}

async function fillKey(app: App, key: string, secret: string) {
  await app.type('#exchange-key-api', key)
  await app.type('#exchange-key-secret', secret)
  await app.click('[data-form-dialog-submit]')
}

for (const width of WIDTHS) {
  test(`Bybit: connect, import, disconnect on an exchange wallet at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.cryptoModule(true)
    const id = await bybitWallet(app)
    await app.at(`/stores/${id}`, { width })
    await app.waitFor(`return !!${CARD}?.querySelector('[data-exchange-connect]')`, 'the connect row')
    await app.page.eval(`${CARD}.scrollIntoView(); return true`)
    await app.screenshot(`bybit-${width}-not-connected`)

    // Empty fields: the messages sit under the fields, nothing is saved.
    await app.click('[data-exchange-connect]')
    await app.waitFor(`return !!${DIALOG}`, 'the key dialog')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return ${DIALOG}.textContent.match(/required/i) !== null`, 'the required messages')
    await app.screenshot(`bybit-${width}-key-required`)

    // A key that can trade is refused under the key field; both fields stay filled.
    await fillKey(app, 'trade-key-0001', 'secret-0001')
    await app.waitFor(`return /read-only key/i.test(${DIALOG}?.textContent ?? '')`, 'the refusal under the key field')
    expect(await app.value('#exchange-key-secret')).toBe('secret-0001')
    await app.screenshot(`bybit-${width}-key-refused`)

    // A read-only key connects: the dialog closes, the card shows the masked key and the last import.
    await app.type('#exchange-key-api', 'readonly-key-0002')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return !${DIALOG} && !!${CARD}?.querySelector('[data-exchange-key]')`, 'the connected card')
    expect(await app.text('[data-exchange-key]')).toContain('read…0002')
    expect(await app.text('[data-exchange-last]')).toMatch(/Checked .*operations recorded: \d+|No syncs yet/)
    await app.screenshot(`bybit-${width}-connected`)

    // «Import now» says it is done, and the last import line names the time and the count.
    await app.click('[data-exchange-sync]')
    await app.waitFor(`return /Sync done/.test(document.body.textContent)`, 'the sync notification')
    expect(await app.text('[data-exchange-last]')).toMatch(/Checked .*operations recorded: \d+/)
    await app.screenshot(`bybit-${width}-imported`)

    // Disconnect asks first; confirming forgets the key.
    await app.click('[data-exchange-disconnect]')
    await app.waitFor(`return !!document.querySelector('[data-overlay="exchange-disconnect"]')`, 'the confirmation')
    await app.screenshot(`bybit-${width}-disconnect-confirm`)
    await app.click('[data-confirm-action]')
    await app.waitFor(`return !!${CARD}?.querySelector('[data-exchange-connect]')`, 'back to the connect row')
  })
}

test('Bybit: below level 3 the card offers the raise', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(false)
  const id = await bybitWallet(app)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return !!${CARD}?.querySelector('[data-exchange-raise]')`, 'the raise row')
  expect(await app.exists('[data-exchange-connect]')).toBe(false)
  await app.screenshot('bybit-1280-level-required')
  await app.click('[data-exchange-raise]')
  await app.waitFor(`return document.querySelector('[data-settings-modules]') !== null`, 'Settings › Modules')
})

test('Bybit: Russian texts', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  const id = await bybitWallet(app)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return !!${CARD}?.querySelector('[data-exchange-connect]')`, 'the connect row')
  expect(await app.text('[data-exchange-card]')).toContain('Подключение Bybit')
  await app.click('[data-exchange-connect]')
  await app.waitFor(`return !!${DIALOG}`, 'the key dialog')
  expect(await app.text('[data-form-dialog-submit]')).toBe('Проверить и подключить')
})
