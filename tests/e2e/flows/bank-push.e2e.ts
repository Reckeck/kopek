// Bank notifications (spec bank-push) on the mock phone: switch a bank on through the window that says what is read,
// get the access, book a purchase on a card seen for the first time (its account is asked once), take the booking back,
// skip an unread text and undo it, see the card in Settings, delete everything. Off Android there is no trace of it.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const MOCK = `${URL_OF} const bank = await import(urlOf('shared/api/mock/commands-bank-push.ts'));
  const { usePlatform } = await import(urlOf('shared/lib/platform.ts'));
  const { queryClient } = await import(urlOf('app/providers/query/index.ts'));`
const CALL = `${URL_OF} const { call } = await import(urlOf('shared/api/ipc.ts'));`
const DIALOG = '[data-overlay="quick-add"]'
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const SETTINGS = '/settings?section=bank-push'
const INBOX = '/money/operations?view=bank'

async function device(app: App, android: boolean) {
  await app.page.eval(`${MOCK}
    bank.resetMockBankPush()
    bank.mockBankPhone.value = ${android}
    usePlatform().os.value = '${android ? 'android' : 'linux'}'
    await queryClient.resetQueries({ queryKey: ['bank-push'] })
    await queryClient.resetQueries({ queryKey: ['bank-inbox'] })
    return true`)
}

afterEach(async () => {
  const app = await connect()
  try {
    await device(app, false)
    await app.page.eval(`${URL_OF} const { quickAddOpen } = await import(urlOf('shared/lib/quick-add.ts'));
      quickAddOpen.value = false; return true`)
  } finally {
    await app.close()
  }
})

const pending = (app: App) =>
  app.page.eval<number>(
    `${CALL} return (await call('list_bank_inbox')).entries.filter((entry) => entry.item.state === 'pending').length`,
  )
const rows = (count: number) => `return document.querySelectorAll('[data-bank-item]').length === ${count}`

/** The app comes back to the front after the system settings: the access is read again, the queue collected. */
const comeBack = (app: App) => app.page.eval(`document.dispatchEvent(new Event('visibilitychange')); return true`)

async function switchOn(app: App, width: 390 | 1280) {
  await app.at(SETTINGS, { width })
  await app.click('[data-bank-switch="tbank"] [role="switch"]')
  await app.waitFor(`return document.querySelector('[data-bank-disclosure]') !== null`, 'what will be read')
  expect((await app.page.eval<BankPushState>(`${CALL} return await call('bank_push_state')`)).banks[0].on).toBe(false)
  await app.screenshot(`bank-push-disclosure-${width}`)
  await app.click('[data-bank-agree]')
  await app.waitFor(`${CALL} return (await call('bank_push_state')).granted`, 'the access')
  await comeBack(app)
  await app.waitFor(`${CALL} return (await call('list_bank_inbox')).entries.length === 4`, 'the notifications')
}

for (const width of [390, 1280] as const) {
  test(`a bank's notifications become operations (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await device(app, true)
    await app.page.eval(`${CALL}
      await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'Push card ${width}', opening: { asset: ${RUB}, amount: '9000' } } })
      const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
      await queryClient.invalidateQueries()
      return true`)
    await switchOn(app, width)

    await app.at('/', { width })
    await app.waitFor(`return document.querySelector('[data-home-bank]') !== null`, 'the to-do on Home')
    expect(await app.text('[data-home-bank]')).toContain('4 операции из банка')
    await app.screenshot(`bank-push-home-${width}`)

    await app.at(INBOX, { width })
    await app.waitFor(rows(4), 'four notifications')
    await app.screenshot(`bank-push-inbox-${width}`)

    // A card seen for the first time: the form names no account and asks for it once.
    const before = await app.page.eval<number>(`${CALL} return (await call('list_transactions')).length`)
    await app.click('[data-bank-item="bank-1"] [data-bank-book]')
    await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-bank-asks]') !== null`, 'the question')
    expect(await app.value(`${DIALOG} #quick-amount`)).toBe('640')
    expect(await app.exists(`${DIALOG} [data-quick-charged], ${DIALOG} #quick-charged`)).toBe(false)
    await app.screenshot(`bank-push-book-${width}`)
    await app.click(`${DIALOG} [data-quick-add-submit]`)
    await app.waitFor(
      `return document.querySelector('${DIALOG} [role="alert"], ${DIALOG} [aria-invalid="true"]') !== null`,
      'no account, no save',
    )
    expect(await pending(app)).toBe(4)

    await app.click(`${DIALOG} #quick-store`)
    await app.clickText('[data-store-tree] [data-tree-row] button, [data-store-tree] button', `Push card ${width}`)
    await app.waitFor(
      `return document.querySelector('${DIALOG} [data-quick-bank-asks]') === null`,
      'the account chosen',
    )
    await app.clickText(`${DIALOG} button`, '^продукты$')
    await app.click(`${DIALOG} [data-quick-add-submit]`)
    await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
    await app.waitFor(rows(3), 'the booked one to go')
    expect(await app.page.eval<number>(`${CALL} return (await call('list_transactions')).length`)).toBe(before + 1)

    // The undo takes the operation back and the notification waits again; the card's account stays known.
    await app.clickText('[data-sonner-toast] button', 'отменить')
    await app.waitFor(rows(4), 'the notification back')
    expect(await app.page.eval<number>(`${CALL} return (await call('list_transactions')).length`)).toBe(before)

    // A price in another currency opens as a price with the charge estimated.
    await app.click('[data-bank-item="bank-2"] [data-bank-book]')
    await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-bank]') !== null`, 'the second one')
    expect(await app.exists(`${DIALOG} [data-quick-bank-asks]`)).toBe(false)
    expect(Number((await app.value(`${DIALOG} #quick-amount`)).replace(',', '.'))).toBe(12.5)
    await app.waitFor(`return document.querySelector('${DIALOG} #quick-charged') !== null`, 'the charge')
    await app.screenshot(`bank-push-foreign-${width}`)
    await app.page.eval(
      `${URL_OF} const { quickAddOpen } = await import(urlOf('shared/lib/quick-add.ts')); quickAddOpen.value = false; return true`,
    )
    await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')

    // A transfer typed by hand before: linking closes the notification and books nothing; the undo keeps the operation.
    expect(await app.exists('[data-bank-item="bank-3"] [data-bank-link]')).toBe(false)
    const typed = await app.page.eval<number>(`${CALL}
      const { entries, cards } = await call('list_bank_inbox')
      const at = entries.find((entry) => entry.item.id === 'bank-3').item.posted_at
      await call('add_transaction', { input: { type: 'topup', store_id: cards[0].store_id, asset: ${RUB}, amount: '3000', parts: [], from: null, fee: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
        common: { timestamp: at, comment: 'typed', categories: ['salary'], flow_id: null, contact_id: null, price_usd: null, fx_override: null, price: null, price_currency: null } } })
      const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
      await queryClient.invalidateQueries()
      return (await call('list_transactions')).length`)
    await app.waitFor(
      `return document.querySelector('[data-bank-item="bank-3"] [data-bank-link]') !== null`,
      'the same one',
    )
    await app.screenshot(`bank-push-recorded-${width}`)
    await app.click('[data-bank-item="bank-3"] [data-bank-link]')
    await app.waitFor(rows(3), 'the linked one to go')
    await app.clickText('[data-sonner-toast] button', 'отменить')
    await app.waitFor(rows(4), 'the linked one back')
    expect(await app.page.eval<number>(`${CALL} return (await call('list_transactions')).length`)).toBe(typed)

    // Skipping deletes the text; the undo gives the same text back.
    const text = await app.text('[data-bank-item="bank-4"] [data-bank-text]')
    expect(text).toContain('Книжный дом')
    await app.click('[data-bank-item="bank-4"] [data-bank-ignore]')
    await app.waitFor(rows(3), 'the skipped one to go')
    await app.clickText('[data-sonner-toast] button', 'отменить')
    await app.waitFor(rows(4), 'the skipped one back')
    expect(await app.text('[data-bank-item="bank-4"] [data-bank-text]')).toBe(text)

    await app.at(SETTINGS, { width })
    await app.waitFor(`return document.querySelector('[data-bank-card="1111"]') !== null`, "the card's account")
    expect(await app.text('[data-bank-access]')).toBe('Работает')
    await app.screenshot(`bank-push-settings-${width}`)
    await app.click('[data-bank-notice] [role="switch"]')
    await app.waitFor(`${CALL} return (await call('bank_push_state')).review_notice === false`, 'no reminder')
    await app.click('[data-bank-wipe]')
    await app.click('[data-overlay="bank-wipe"] [data-confirm-action]')
    await app.waitFor(`${CALL} return (await call('list_bank_inbox')).entries.length === 0`, 'everything deleted')
  })
}

for (const width of [390, 1280] as const) {
  test(`an own app and a rule made by tapping the words (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await device(app, true)
    await app.at(SETTINGS, { width })
    await app.click('[data-bank-add]')
    await app.waitFor(`return document.querySelector('[data-bank-app="com.example.wallet"]') !== null`, 'the apps')
    await app.screenshot(`bank-rule-apps-${width}`)
    await app.click('[data-bank-app="com.example.wallet"]')
    await app.waitFor(`return document.querySelector('[data-bank-disclosure]') !== null`, 'what will be read')
    await app.click('[data-bank-agree]')
    await app.waitFor(`${CALL} return (await call('bank_push_state')).granted`, 'the access')
    await comeBack(app)

    await app.click('[data-bank-open="com.example.wallet"]')
    await app.waitFor(`return document.querySelectorAll('[data-bank-sample]').length === 3`, 'three texts')
    await app.screenshot(`bank-rule-app-${width}`)
    await app.click('[data-bank-sample="com.example.wallet-1"] [data-bank-sample-mark]')
    const RULE = '[data-overlay="bank-rule"]'
    await app.waitFor(`return document.querySelector('${RULE} [data-bank-rule-fits]') !== null`, 'the guess')
    expect(await app.text(`${RULE} [data-bank-rule-result]`)).toContain('Чайная лавка')
    await app.screenshot(`bank-rule-editor-${width}`)

    // Without the sum nothing is saved and the window says what is missing; a tap puts the mark back.
    await app.click(`${RULE} [data-bank-mark="amount"]`)
    await app.waitFor(
      `return document.querySelector('${RULE} [data-bank-rule-problem="no_amount"]') !== null`,
      'no sum',
    )
    await app.click(`${RULE} [data-form-dialog-submit]`)
    await app.waitFor(`return document.querySelector('${RULE} [role="alert"]') !== null`, 'the refusal')
    await app.click(`${RULE} [data-bank-field="amount"]`)
    await app.clickText(`${RULE} [data-bank-part="text"] [data-bank-mark]`, '^1.250,50$')
    await app.waitFor(`return document.querySelector('${RULE} [data-bank-rule-fits]') !== null`, 'the sum again')
    await app.click(`${RULE} [data-form-dialog-submit]`)
    await app.waitFor(`return document.querySelector('${RULE}') === null`, 'the rule saved')

    // Both payments are read by the one rule, the advert still waits.
    await app.waitFor(`return document.querySelectorAll('[data-bank-sample]').length === 1`, 'the advert left')
    expect(await app.text('[data-bank-rule]')).toContain('Магазин или имя')
    await app.screenshot(`bank-rule-saved-${width}`)

    await app.at(INBOX, { width })
    await app.waitFor(rows(3), 'the inbox')
    expect(await app.text('[data-bank-item="com.example.wallet-2"]')).toContain('Киоск')
    await app.screenshot(`bank-rule-inbox-${width}`)
    await app.click('[data-bank-item="com.example.wallet-3"] [data-bank-teach]')
    await app.waitFor(`return document.querySelector('${RULE} [data-bank-rule-kind]') !== null`, 'the editor')
  })
}

test('off Android nothing of it shows', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=accounting')
  await app.waitFor(`return document.querySelector('[data-settings-categories]') !== null`, 'the section')
  expect(await app.exists('[data-settings-bank-push-row]')).toBe(false)
  await app.at('/money/operations')
  await app.waitFor(`return document.querySelector('[data-ops-views]') !== null`, 'the switch')
  expect(await app.text('[data-ops-views]')).not.toContain('Из банка')
})
