// Owner Q72 (29.11): «Krugthai — Колин счёт» made in baht with nothing on it forgot baht until its first operation, the
// page read everything in the base currency, and «Повторить» dropped the operation's currency.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

/** Picks a currency in the open CurrencyPicker by its search. */
async function pickCurrency(app: App, search: string, row: string) {
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `const box = document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]') ?? document.querySelector('[role="dialog"]');
     box.querySelector('input').id = 'q72-search'; return true`,
  )
  await app.type('#q72-search', search)
  await app.clickText('[role="option"]', row)
}

const figure = (app: App) =>
  app.page.eval<string>(`return document.querySelector('[data-account-balance] .figure')?.textContent ?? ''`)

test('Q72: a bank made in baht with zero reads 0 ฿, and quick add starts in baht', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/capital')
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="card"]')
  await app.type('#new-account-name', 'Krugthai Q72')
  // Q105: the currency is the button inside the opening sum's field.
  await app.click(':has(> #new-account-amount) button[data-money-currency]')
  await pickCurrency(app, 'thb', 'thb\\s*таиланд')
  await app.waitFor(
    `return document.querySelector('#new-account-amount')?.parentElement?.textContent.includes('฿')`,
    'baht chosen',
  )
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new account page')
  const storeId = await app.page.eval<string>(`return location.pathname.split('/').pop()`)

  const stored = await app.page.eval<Store>(
    `${IPC} return (await call('get_store_overview', { storeId: '${storeId}', includeChildren: true })).store`,
  )
  expect(stored.currency).toBe('THB')
  await app.waitFor(`return document.querySelector('[data-account-balance] .figure')?.textContent.includes('฿')`, '0 ฿')
  expect((await figure(app)).replace(/\s/g, '')).toBe('0฿')
  expect(await app.exists('[data-account-equivalent]')).toBe(false)
  await app.waitFor(
    `return document.querySelector('[data-account-currency]')?.textContent.includes('฿')`,
    'the currency row',
  )
  await app.screenshot('q72-bank-thb-empty')

  await app.click('[data-tour="quick-add"]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="THB"]') !== null`,
    'THB by default on the empty account',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('${DIALOG} #quick-amount')?.parentElement?.textContent ?? ''`,
    ),
  ).toContain('฿')
})

/** A bank made through the core with an opening sum, the given currency kept; its id. */
const bankWith = (name: string, code: string, amount: string) => `${IPC}
  const asset = { symbol: '${code}', name: '${code}', coingecko_id: null, chain: 'fiat', contract: null, quote: '${code}' }
  const input = { name: '${name}', kind: 'bank', color: '', note: '', parent_id: null, sub_type: null, binding: null,
    purpose: null, liability: null, contact_id: null, custody: null, property: null, secured_by: null, provider: null,
    margin: null, opening: { asset, amount: '${amount}' }, card: null, currency: '${code}' }
  const bank = await call('create_store', { input })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return bank.id`

test('Q72: an account holding only baht reads in baht', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const bank = await app.page.eval<string>(bankWith('Bangkok Q72', 'THB', '5000'))
  await app.at(`/stores/${bank}`)
  await app.waitFor(
    `return document.querySelector('[data-account-balance] .figure')?.textContent.includes('฿')`,
    'the sum in baht',
  )
  expect((await figure(app)).replace(/\s/g, '')).toBe('5000฿')
  await app.screenshot('q72-bank-thb-held')
})

test('Q72: «Повторить» of a baht operation starts in baht on a dollar account', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const bank = await app.page.eval<string>(bankWith('Dollar Q72', 'USD', '1000'))
  // 350 baht came in on the dollar account; dollars stay its largest money, so its own currency.
  const tx = await app.page.eval<string>(
    `${IPC}
     const { emptyQuickForm, quickFormToInput } = await import('/src/features/transaction-create/lib/quick-form.ts')
     const { fiatRef } = await import('/src/shared/lib/asset-ref.ts')
     const form = { ...emptyQuickForm('topup', '${bank}'), amount: '350', categories: ['salary'] }
     const saved = await call('add_transaction', { input: quickFormToInput(form, fiatRef('THB')) })
     const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries()
     return JSON.stringify(saved)`,
  )
  await app.at(`/stores/${bank}`)
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts'); openQuickAdd({ storeId: '${bank}' }); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="USD"]') !== null`,
    'USD by default',
  )
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')
  await app.page.eval(
    `const { txRepeatRequest } = await import('/src/features/transaction-create/index.ts');
     const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts');
     const request = txRepeatRequest(JSON.parse(${JSON.stringify(tx)}));
     if (!request) return false;
     openQuickAdd(request); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="THB"]') !== null`,
    'the repeat in baht',
  )
})
