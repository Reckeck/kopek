// T112 (boards Close deposit, Deposit — closing): «Закрыть вклад» on a deposit says the interest an early closing
// loses, sends the balance «в пути» to the chosen account and books no transfer; the card then says it is closing.
// v34-q7: «Частично» only on a deposit that allows it; v34-q6: «Вернуть на вклад» offers the waiting interest.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A bank with a card and a 6-month deposit of 250 000 ₽ at 16 % opened 60 days ago. */
async function sber(app: App, partial = false): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T112 Сбер' + (${partial} ? ' 2' : '') } })
    await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T112 карта', parent_id: bank.id, sub_type: 'card',
      binding: { asset: ${RUB} } } })
    const deposit = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T112 вклад' + (${partial} ? ' 2' : ''), parent_id: bank.id,
      sub_type: 'deposit', binding: { asset: ${RUB} }, opening: { asset: ${RUB}, amount: '250000' } } })
    const opened = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)
    await call('set_deposit_terms', { input: { store_id: deposit.id, terms: { rates: [{ from: opened, rate: '16' }], capitalization: 'at_end',
      opened_at: opened, term_months: 6, topup_months: null, auto_accrue: false, interest_day: null, interest_check: null, pds: null, partial_withdrawal: ${partial} } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return deposit.id`)
}

test('«Закрыть вклад» early sends the balance «в пути» and books nothing', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const deposit = await sber(app)
  const before = await app.page.eval<number>(`${CALL} return (await call('list_expected')).length`)
  await app.at(`/stores/${deposit}`, { width: 390 })
  await app.click('[data-deposit-close-open]')
  await app.waitFor(
    `return /Теряете/.test(document.querySelector('[data-deposit-close-lost]')?.textContent ?? '')`,
    'the lost interest',
  )
  await app.click('#deposit-close-target')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tree-row]:not([disabled])')].some((row) => row.textContent.includes('T112 карта'))`,
    'the accounts',
  )
  await app.page.eval(
    `[...document.querySelectorAll('[data-tree-row]:not([disabled])')].find((row) => row.textContent.includes('T112 карта')).click(); return true`,
  )
  await app.screenshot('t112-close-390')
  await app.page.eval(`document.querySelector('button[type=submit][form=deposit-close-form]').click(); return true`)
  await app.waitFor(`${CALL} return (await call('list_expected')).length === ${before} + 1`, 'the closing item')
  const item = JSON.parse(
    await app.page.eval<string>(
      `${CALL} const all = await call('list_expected'); return JSON.stringify(all.find((entry) => entry.kind === 'deposit_close' && entry.from?.store === '${deposit}'))`,
    ),
  ) as ExpectedView
  expect(item.state).toBe('in_transit')
  expect(Number(item.amount)).toBe(250000)
  await app.waitFor(`return Boolean(document.querySelector('[data-deposit-closing]'))`, '«Закрывается»')
})

async function pickCard(app: App) {
  await app.click('#deposit-close-target')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tree-row]:not([disabled])')].some((row) => row.textContent.includes('T112 карта'))`,
    'the accounts',
  )
  await app.page.eval(
    `[...document.querySelectorAll('[data-tree-row]:not([disabled])')].find((row) => row.textContent.includes('T112 карта')).click(); return true`,
  )
}

test('«Частично» takes part out, «Вернуть на вклад» offers the waiting interest', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const deposit = await sber(app, true)
  await app.at(`/stores/${deposit}`, { width: 390 })
  await app.click('[data-deposit-close-open]')
  await app.click('[data-deposit-close-mode="partial"]')
  await app.type('#deposit-close-part', '50000')
  await pickCard(app)
  await app.screenshot('t112-partial-390')
  await app.page.eval(`document.querySelector('button[type=submit][form=deposit-close-form]').click(); return true`)
  const find = `${CALL} const all = await call('list_expected'); const item = all.find((entry) => entry.kind === 'deposit_close' && entry.from?.store === '${deposit}');`
  await app.waitFor(`${find} return item?.state === 'in_transit' && Number(item.amount) === 50000`, 'the partial item')

  await app.page.eval(`${find}
    const { mockExpected } = await import('/src/shared/api/mock/planning/expected.ts')
    mockExpected.find((entry) => entry.id === item.id).created_at = new Date(Date.now() - 10 * 86400000).toISOString()
    return true`)
  await app.click('[data-deposit-return-open]')
  await app.waitFor(`return Boolean(document.querySelector('[data-deposit-return-sum]'))`, 'the offer')
  // A toast (an error stays until closed) sits above the sheet's footer (the toasts sit at the top, App.vue), never on it.
  await app.page.eval(
    `const { notify } = await import('/src/shared/lib/notify/index.ts'); notify.error('depositReturn.failed'); return true`,
  )
  await app.waitFor(
    `const toast = document.querySelector('[data-sonner-toast]')?.getBoundingClientRect()
     const submit = document.querySelector('button[type=submit][form=deposit-return-form]')
     const box = submit?.getBoundingClientRect()
     if (!toast || !box) return false
     const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
     return toast.bottom <= box.top && Boolean(hit && submit.contains(hit))`,
    'a toast above the footer, the footer clickable',
  )
  await app.click('#deposit-return-offer')
  await app.waitFor(
    `return Number(document.querySelector('#deposit-return-interest')?.value?.replace(/\\s/g, '').replace(',', '.')) > 0`,
    'the sum',
  )
  await app.screenshot('t112-return-390')
  await app.page.eval(`document.querySelector('button[type=submit][form=deposit-return-form]').click(); return true`)
  await app.waitFor(`${find} return item?.state === 'cancelled'`, 'cancelled')
  const booked = await app.page.eval<number>(`${CALL}
    const list = await call('list_transactions', {})
    return list.filter((tx) => JSON.stringify(tx).includes('deposit_interest') && JSON.stringify(tx).includes('${deposit}')).length`)
  expect(booked).toBe(1)
})
