// Owner Q77 (29.11): «Перевод куда — должна быть возможность выбора людей/компаний». A transfer's «Куда» and «Откуда»
// are one picker: «Мои счета» and «Люди и компании» with «+ Новый контакт»; a contact makes it a transfer to or from them.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const PICKER = '[data-overlay="store-select"]'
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
      const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('en'); return true`,
    )
  } finally {
    await app.close()
  }
})

async function openTransfer(app: App) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.click(`${DIALOG} [data-kind="transfer"]`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the destination')
}

/** Open a side's picker and wait for its «Люди и компании» part. */
async function openSide(app: App, id: string) {
  await app.click(`${DIALOG} #${id}`)
  await app.waitFor(
    `return document.querySelector('${PICKER} [data-side-contacts]') !== null`,
    'the people and companies',
  )
  expect(await app.exists(`${PICKER} [data-picker-section="wallets"]`)).toBe(true)
  expect(await app.exists(`${PICKER} [data-picker-section="other"]`)).toBe(true)
}

/** The transfer saved with this amount: its JSON, to look for a side's contact in. */
const savedTransfer = (app: App, amount: string) =>
  app.page.eval<string>(`${IPC}
    const all = await call('list_transactions', {})
    const tx = all.find((entry) => { const text = JSON.stringify(entry); return text.includes('"transfer"') && text.includes('"${amount}"') })
    return tx ? JSON.stringify(tx) : ''`)

test('Q77: «Куда» → «Люди и компании» → a new company → a transfer to that contact', async ({ app }) => {
  await russian(app)
  await app.at('/')
  await openTransfer(app)
  await openSide(app, 'quick-to-store')
  await app.type(`${PICKER} input`, 'ООО Ромашка')
  await app.click(`${PICKER} [data-contact-create]`)
  await app.waitFor(`return document.querySelector('[data-contact-editor]') !== null`, 'the contact editor')
  expect(await app.value('[data-contact-name]')).toBe('ООО Ромашка')
  // The editor asks the kind: a company.
  await app.clickText('[data-contact-kind] button', '^Компания')
  await app.click('[data-contact-save]')
  await app.waitFor(`return document.querySelector('[data-contact-editor]') === null`, 'the editor closed')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-to-store')?.textContent.includes('ООО Ромашка')`,
    'the company on «Куда»',
  )
  // «Ещё» keeps «В долг» for a transfer with a contact side.
  await app.click(`${DIALOG} [data-quick-more]`)
  await app.waitFor(`return document.querySelector('[data-quick-debt]') !== null`, 'the loan switch')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-quick-debt]') === null`, 'the more sheet closed')

  await app.type(`${DIALOG} #quick-amount`, '777')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')

  const contactId = await app.page.eval<string>(`${IPC}
    const made = (await call('list_contacts')).filter((contact) => contact.name === 'ООО Ромашка')
    return made.at(-1)?.kind === 'company' ? made.at(-1).id : ''`)
  expect(contactId).toBeTruthy()
  const tx = await savedTransfer(app, '777')
  expect(tx).toContain(`"contact_id":"${contactId}"`)
})

test('Q77: «Откуда» → a person → a transfer from that contact onto the wallet', async ({ app }) => {
  await russian(app)
  await app.at('/')
  await openTransfer(app)
  await openSide(app, 'quick-store')
  await app.type(`${PICKER} input`, 'Олег')
  await app.click(`${PICKER} [data-contact-pick="mock-contact-oleg"]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('Олег')`,
    'Oleg on «Откуда»',
  )
  // Only one side can be a contact: «Куда» offers only the own accounts now.
  // The «Откуда» picker is gone before «Куда» opens (a closing layer would take the click as one outside it).
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the first picker closed')
  await app.click(`${DIALOG} #quick-to-store`)
  await app.waitFor(`return document.querySelector('${PICKER} [data-store-tree]') !== null`, 'the wallet list')
  expect(await app.exists(`${PICKER} [data-side-contacts]`)).toBe(false)
  await app.click(`${PICKER} [data-tree-row][aria-pressed]`)
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the wallet picked')

  await app.type(`${DIALOG} #quick-amount`, '555')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')
  const tx = JSON.parse(await savedTransfer(app, '555'))
  expect(JSON.stringify(tx)).toContain('"contact_id":"mock-contact-oleg"')
})

/** «Изменить» of the saved operation the filter finds (the card's way: `txEditRequest`). */
async function editTx(app: App, find: string) {
  // The operation saved a moment ago may not be listed yet on a slow runner: wait for it, then open it.
  await app.waitFor(
    `${IPC} return (await call('list_transactions', {})).some((entry) => ${find})`,
    'the operation in the list',
  )
  const id = await app.page.eval<string>(`${IPC}
    const { txEditRequest } = await import('/src/features/transaction-create/index.ts')
    const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
    const tx = (await call('list_transactions', {})).find((entry) => ${find})
    const request = tx && txEditRequest(tx)
    if (request) openQuickAdd(request)
    return request ? 'ok' : ''`)
  expect(id).toBe('ok')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-edit]') !== null`, 'the edit form as lines')
}

test('Q77: «Изменить» keeps the contact side of a transfer and picks the «Кому» of an expense', async ({ app }) => {
  await russian(app)
  await app.at('/')
  // A transfer to a contact is edited as lines too, its «Куда» showing the contact.
  await editTx(
    app,
    `JSON.stringify(entry).includes('"transfer"') && JSON.stringify(entry).includes('"contact_id":"mock-contact-oleg"')`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-transfer-contact="mock-contact-oleg"]') !== null`,
    'Oleg on a side',
  )
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the edit closed')

  // An expense: «Кому» is the contact picker, the free text a line under it.
  await editTx(app, `'payment' in entry && entry.payment.meta.origin === 'manual' && !entry.payment.meta.contact_id`)
  expect(await app.exists(`${DIALOG} #quick-payee`)).toBe(true)
  await app.click(`${DIALOG} #quick-contact`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="contact-select"] input') !== null`,
    'the contact picker',
  )
  await app.type('[data-overlay="contact-select"] input', 'Олег')
  await app.click('[data-overlay="contact-select"] [data-contact-pick="mock-contact-oleg"]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-contact')?.textContent.includes('Олег')`,
    'Oleg as «Кому»',
  )
  const id = await app.page.eval<string>(
    `const { quickAddRequest } = await import('/src/shared/lib/quick-add.ts'); return quickAddRequest.value?.edit?.payment?.meta.id ?? ''`,
  )
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the edit saved')
  await app.waitFor(
    `${IPC} const tx = (await call('list_transactions', {})).find((entry) => entry.payment?.meta.id === '${id}'); return tx?.payment.meta.contact_id === 'mock-contact-oleg'`,
    'the expense names Oleg',
  )
})
