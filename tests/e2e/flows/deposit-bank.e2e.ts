import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

/** The bits of a store the scenarios read back from the backend. */
interface SavedStore {
  id: string
  parent_id: string | null
  sub_type: string | null
  deposit?: { rates: { rate: string }[] }
}

const storeNamed = (app: App, name: string) =>
  app.page.eval<SavedStore | null>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === '${name}') ?? null`,
  )

/** A top-level bank account of the given group, the way the old «Новый счёт» made a «вклад». */
const topLevel = (app: App, name: string, purpose: 'everyday' | 'savings') =>
  app.page.eval<string>(`${CALL}
    const store = await call('create_store', { input: { name: '${name}', kind: 'bank', color: '', note: '', purpose: '${purpose}', currency: 'RUB' } })
    ${REFRESH}
    return store.id`)

const gone = (selector: string) => `return document.querySelector(${JSON.stringify(selector)}) === null`
const shown = (selector: string) => `return document.querySelector(${JSON.stringify(selector)}) !== null`

/** The page of a deposit under a bank: «Проценты» at its rate and «Условия». */
async function expectDepositPage(app: App, rate: string) {
  await app.waitFor(shown('[data-account-card="deposit"] [data-deposit-row]'), '«Проценты»')
  expect(await app.text('[data-account-card="deposit"]')).toContain(rate)
  expect(await app.exists('[data-account-terms]')).toBe(true)
  expect(await app.exists('[data-attach-to-bank]')).toBe(false)
}

// Owner 07.12 (accounts-rework W5): the card form has no «Можно потратить» switch; a deposit is made under a bank; an
// old «вклад» kept as an account of its own moves under a bank from its page and from «Требует внимания».
for (const width of [1280, 390] as const) {
  test(`the card form has no «Можно потратить» switch (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="card"]')
    await app.waitFor(shown('#new-account-name'), 'the card form')
    expect(await app.exists('[data-overlay="new-account"] [role="switch"]')).toBe(false)
    expect(await app.text('[data-new-account-group-hint]')).toContain('Можно потратить')
    await app.screenshot(`w5-card-form-${width}`)
  })

  test(`a deposit from «Новый счёт» is a sub-account of a new bank with «Проценты» and «Условия» (${width})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    // Two banks at least, whatever ran before: nothing is preselected, so the bank has to be chosen.
    await topLevel(app, `W5 first bank ${width}`, 'everyday')
    await topLevel(app, `W5 second bank ${width}`, 'everyday')
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="deposit"]')
    await app.waitFor(shown('[data-new-deposit-form]'), 'the deposit form')
    await app.screenshot(`w5-deposit-form-${width}`)

    // Save with no bank: the message sits under the field, the button stays active.
    await app.click('[data-new-account-save]')
    await app.waitFor(shown('[data-new-deposit-form] [data-invalid="true"]'), 'the bank is required')

    await app.click('[data-deposit-bank-pick]')
    await app.click('[data-deposit-bank-new]')
    await app.type('[data-deposit-bank-name]', `W5 new bank ${width}`)
    await app.type('#new-deposit-name', `W5 savings ${width}`)
    expect(await app.text('[data-new-deposit-form]')).not.toContain('Сколько там сейчас. ')
    await app.type('#new-deposit-amount', '50000')
    await app.type('#new-deposit-rate', '16')
    await app.screenshot(`w5-deposit-form-filled-${width}`)
    await app.click('[data-new-account-save]')
    await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new account page')

    const bank = await storeNamed(app, `W5 new bank ${width}`)
    const savings = await storeNamed(app, `W5 savings ${width}`)
    expect(bank?.parent_id ?? null).toBeNull()
    expect(savings?.parent_id).toBe(bank?.id)
    expect(savings?.sub_type).toBe('savings')
    expect(savings?.deposit?.rates.map((period) => period.rate)).toEqual(['16'])
    expect(await app.page.eval<string>(`return location.pathname.split('/').pop()`)).toBe(savings?.id)
    await expectDepositPage(app, '16')
    // Made today: the interest so far is today's only (50 000 × 16 % / 365), this month and since January alike.
    const report = await app.page.eval<{ accrued_month: string; accrued_year: string }>(
      `${CALL} return call('get_deposit_report', { storeId: '${savings?.id}' })`,
    )
    expect(report.accrued_month).toBe('21.92')
    expect(report.accrued_year).toBe('21.92')
    await app.screenshot(`w5-deposit-page-${width}`)
  })

  // Rule 13: what the core refuses by a known rule (R5, a name taken under the bank) the form says under the field.
  test(`a deposit's name taken under its bank is refused under «Название», an empty one gets a free default (${width})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    const bankName = `W5 named bank ${width}`
    const bankId = await topLevel(app, bankName, 'everyday')
    await app.page.eval(`${CALL}
      await call('create_store', { input: { name: 'Накопительный', kind: 'bank', color: '', note: '', parent_id: '${bankId}',
        sub_type: 'savings', binding: { asset: { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' } } } })
      ${REFRESH}
      return true`)
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="deposit"]')
    await app.click('[data-deposit-bank-pick]')
    await app.clickText('[data-overlay="store-select"] [data-tree-row]', bankName)
    await app.waitFor(gone('[data-overlay="store-select"]'), 'the bank picked')
    await app.waitFor(
      `return document.querySelector('#new-deposit-name')?.placeholder === 'Накопительный 2'`,
      'the free default name',
    )

    await app.type('#new-deposit-name', 'накопительный')
    await app.click('[data-new-account-save]')
    await app.waitFor(
      `return document.querySelector('[data-invalid="true"]:has(#new-deposit-name)')?.textContent.includes('уже есть')`,
      'the error under «Название»',
    )
    expect(await app.page.eval<string>(`return document.activeElement?.id ?? ''`)).toBe('new-deposit-name')
    expect(await app.exists('[data-sonner-toast][data-type="error"]')).toBe(false)
    expect(await app.page.eval<boolean>(`return location.pathname.startsWith('/stores/')`)).toBe(false)
    await app.screenshot(`w5-deposit-name-taken-${width}`)

    await app.type('#new-deposit-name', '')
    await app.click('[data-new-account-save]')
    await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new account page')
    const made = await app.page.eval<SavedStore & { name: string }>(
      `${CALL} return (await call('list_stores')).find((store) => store.id === location.pathname.split('/').pop())`,
    )
    expect(made.name).toBe('Накопительный 2')
    expect(made.parent_id).toBe(bankId)
  })

  test(`«Перенести в банк» on the page of an old top-level deposit puts it under the picked bank (${width})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    const bankId = await topLevel(app, `W5 bank ${width}`, 'everyday')
    const oldId = await topLevel(app, `W5 old deposit ${width}`, 'savings')
    await app.at(`/stores/${oldId}`, { width })
    await app.waitFor(shown('[data-attach-to-bank]'), 'the notice')
    expect(await app.exists('[data-account-card="deposit"]')).toBe(false)
    await app.page.eval(
      `document.querySelector('[data-attach-to-bank]').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`w5-notice-${width}`)

    await app.click('[data-attach-to-bank-open]')
    await app.waitFor(shown('[data-overlay="attach-to-bank"]'), 'the dialog')
    await app.click('[data-overlay="attach-to-bank"] [data-deposit-bank-pick]')
    await app.clickText('[data-overlay="store-select"] [data-tree-row]', `W5 bank ${width}`)
    await app.waitFor(gone('[data-overlay="store-select"]'), 'the bank picked')
    await app.type('#attach-to-bank-rate', '12')
    await app.screenshot(`w5-attach-dialog-${width}`)
    await app.click('[data-overlay="attach-to-bank"] [data-form-dialog-submit]')
    await app.waitFor(gone('[data-overlay="attach-to-bank"]'), 'the dialog closed')

    const moved = await storeNamed(app, `W5 old deposit ${width}`)
    expect(moved?.id).toBe(oldId)
    expect(moved?.parent_id).toBe(bankId)
    expect(moved?.sub_type).toBe('savings')
    expect(moved?.deposit?.rates.map((period) => period.rate)).toEqual(['12'])
    await expectDepositPage(app, '12')
  })

  test(`«Требует внимания» of «Капитал» lists an old deposit and moves it into a new bank (${width})`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    const name = `W5 loose ${width}`
    const looseId = await topLevel(app, name, 'savings')
    const row = `[...document.querySelectorAll('[data-attention="looseDeposit"]')].find((el) => el.textContent.includes('${name}'))`
    await app.at('/capital', { width })
    await app.waitFor(`return Boolean(${row})`, 'the row of the loose deposit')
    await app.page.eval(`${row}.scrollIntoView({ block: 'center' }); return true`)
    await app.screenshot(`w5-capital-attention-${width}`)
    await app.page.eval(`${row}.querySelector('[data-attention-attach]').click(); return true`)
    await app.waitFor(shown('[data-overlay="attach-to-bank"]'), 'the dialog')
    expect(await app.text('[data-overlay="attach-to-bank"]')).toContain(name)

    await app.click('[data-overlay="attach-to-bank"] [data-deposit-bank-pick]')
    await app.click('[data-deposit-bank-new]')
    await app.type('[data-deposit-bank-name]', `W5 loose bank ${width}`)
    await app.click('[data-overlay="attach-to-bank"] [data-deposit-kind="deposit"]')
    await app.waitFor(shown('[data-overlay="attach-to-bank"] [data-deposit-term]'), 'the term of a «вклад»')
    await app.type('#attach-to-bank-rate', '14')
    await app.screenshot(`w5-capital-attach-dialog-${width}`)
    await app.click('[data-overlay="attach-to-bank"] [data-form-dialog-submit]')
    await app.waitFor(gone('[data-overlay="attach-to-bank"]'), 'the dialog closed')

    const bank = await storeNamed(app, `W5 loose bank ${width}`)
    const moved = await storeNamed(app, name)
    expect(moved?.id).toBe(looseId)
    expect(moved?.parent_id).toBe(bank?.id)
    expect(moved?.sub_type).toBe('deposit')
    await app.waitFor(`return !(${row})`, 'the row is gone')
  })
}
