// Owner Q80 (29.11): «В обмене нельзя указать контрагента/посредника/p2p платформу» — an exchange gets «Через кого», one
// contact picker with «+ Новый контакт». Q81: «свой курс, по умолчанию ставится полученный с рынка» — «Курс» starts on
// the market rate, a typed one recomputes «Получил» and is stored; the card says «свой», «Повторить» keeps both.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const CONTACTS = '[data-overlay="contact-select"]'
const PICKER = '[data-overlay="store-select"]'
const RATE = `${DIALOG} [data-rate-input]`
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

/** `unlock` keeps the locale of a session another file opened: this file reads Russian texts (put back after each). */
async function russian(app: App) {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('ru'); return true`,
  )
}

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false;
      const { txDetailsTx } = await import('/src/shared/lib/tx-details.ts'); txDetailsTx.value = null;
      const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('en'); return true`,
    )
  } finally {
    await app.close()
  }
})

/** Pick a wallet on a side of the transfer: the first row whose text matches `pattern`. */
async function pickSide(app: App, id: string, pattern: string) {
  await app.click(`${DIALOG} #${id}`)
  await app.waitFor(`return document.querySelector('${PICKER} [data-tree-row][aria-pressed]') !== null`, 'the wallets')
  const picked = await app.page.eval<boolean>(
    `const row = [...document.querySelectorAll('${PICKER} [data-tree-row][aria-pressed]')].find((entry) => /${pattern}/.test(entry.textContent)); row?.click(); return Boolean(row)`,
  )
  expect(picked).toBe(true)
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the wallet picked')
}

/** Quick add as an exchange of rubles for USDT: «Перевод», a ruble wallet gives, a USDT one gets. */
async function openExchange(app: App) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.click(`${DIALOG} [data-kind="transfer"]`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the destination')
  await pickSide(app, 'quick-store', '₽')
  await pickSide(app, 'quick-to-store', 'USDT')
  await app.waitFor(`return document.querySelectorAll('${DIALOG} [data-exchange-side]').length === 2`, 'the exchange')
}

const source = (app: App) =>
  app.page.eval<string>(`return document.querySelector('${DIALOG} [data-rate-source]')?.dataset.source ?? ''`)

test('Q80 + Q81: «Через кого» → a new «Bybit P2P», an own rate → the card says both → «Повторить» keeps them', async ({
  app,
}) => {
  await russian(app)
  await app.at('/')
  await openExchange(app)

  // «Курс» starts on the market rate of the pair.
  await app.waitFor(`return document.querySelector('${RATE}')?.value !== ''`, 'the market rate prefilled')
  expect(await source(app)).toBe('market')

  // «Через кого» → «+ Новый контакт»: the editor starts it as an exchanger, the kind can still be changed.
  await app.click(`${DIALOG} #quick-via`)
  await app.waitFor(`return document.querySelector('${CONTACTS} input') !== null`, 'the contact picker')
  await app.type(`${CONTACTS} input`, 'Bybit P2P')
  await app.click(`${CONTACTS} [data-contact-create]`)
  await app.waitFor(`return document.querySelector('[data-contact-editor]') !== null`, 'the contact editor')
  expect(await app.value('[data-contact-name]')).toBe('Bybit P2P')
  expect(await app.exists('[data-contact-exchanger]')).toBe(true)
  await app.click('[data-contact-save]')
  await app.waitFor(`return document.querySelector('[data-contact-editor]') === null`, 'the editor closed')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-via')?.textContent.includes('Bybit P2P')`,
    'Bybit P2P as «Через кого»',
  )

  // An own rate recomputes «Получил» from «Отдал».
  await app.type(`${DIALOG} #quick-amount`, '45000')
  await app.type(RATE, '93,75')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-got')?.value === '480'`,
    '«Получил» at the own rate',
  )
  expect(await source(app)).toBe('own')
  expect(await app.exists(`${DIALOG} [data-rate-reset]`)).toBe(true)
  await app.screenshot('q80-exchange-form')

  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the exchange saved')
  const saved = await app.page.eval<string>(`${IPC}
    const contact = (await call('list_contacts')).filter((entry) => entry.name === 'Bybit P2P').at(-1)
    const tx = (await call('list_transactions', {})).find((entry) => entry.convert?.from.amount === '45000' && entry.convert?.rate_override === '93.75')
    return tx && contact && contact.kind === 'exchanger' && tx.convert.meta.contact_id === contact.id ? JSON.stringify(tx) : ''`)
  expect(saved).toBeTruthy()

  // The card: «Через кого  Bybit P2P» and «Курс … · свой».
  await app.page.eval(
    `const { openTxDetails } = await import('/src/shared/lib/tx-details.ts'); openTxDetails(JSON.parse(${JSON.stringify(saved)})); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-tx-card-rate-marker]')?.textContent.includes('свой')`,
    'the own rate',
  )
  expect(await app.text('[data-tx-card-facts]')).toContain('Через кого')
  expect(await app.text('[data-tx-card-facts]')).toContain('Bybit P2P')
  await app.screenshot('q80-exchange-card')

  // «Повторить» starts the same exchange: the contact and the own rate.
  await app.click('[data-tx-card-repeat]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-via')?.textContent.includes('Bybit P2P')`,
    'the repeat through Bybit P2P',
  )
  await app.waitFor(`return document.querySelector('${RATE}')?.value === '93,75'`, 'the repeat at the own rate')
  // Q125: the card closed for the form — it does not stay on top of «Новая операция».
  await app.waitFor(
    `return document.querySelector('[data-overlay="tx-card"]') === null`,
    'the card closed for the repeat',
  )
  expect(await source(app)).toBe('own')
  // Q124: the repeat is the same exchange of that day — the form says so before it is saved a second time.
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-similar]') !== null`,
    '«Похожая операция уже есть»',
  )
  await app.screenshot('q124-similar-hint')

  // «Сбросить к рыночному» brings the market rate back and stores none.
  await app.click(`${DIALOG} [data-rate-reset]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-rate-source]')?.dataset.source === 'market'`,
    'the market again',
  )
})
