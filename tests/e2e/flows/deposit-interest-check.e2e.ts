import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

// Owner Q110: interest comes on the bank's day; after the app books it, «Нужно сделать» asks whether it is right,
// «Исправить» puts the bank's sum into the same operation and the terms card says «проверено».
test('a savings account paying on the 15th asks «верно?» on Home, «Исправить» 1 300 corrects the operation', async ({
  app,
}) => {
  await app.unlock()
  const id = await app.page.eval<string>(`${CALL}
    const bank = await call('create_store', { input: { name: 'Q110 bank', kind: 'bank', color: '', note: '' } })
    const store = await call('create_store', { input: { name: 'Q110 cushion', kind: 'bank', color: '', note: '', parent_id: bank.id,
      sub_type: 'savings', binding: { asset: ${RUB} } } })
    await call('set_deposit_terms', { input: { store_id: store.id, terms: { rates: [{ from: '2026-01-01', rate: '16' }],
      capitalization: 'monthly', opened_at: null, term_months: null, auto_accrue: true, pds: null } } })
    ${REFRESH}
    return store.id`)

  await app.at(`/stores/${id}`, { width: 1280 })
  await app.click('#deposit-interest-day')
  await app.waitFor(`return document.querySelector('[data-day-grid]') !== null`, 'the day grid')
  expect(await app.exists('[data-interest-day-choice="last_day"]')).toBe(true)
  await app.click('[data-day-grid] [data-day="15"]')
  await app.waitFor(
    `${CALL} return (await call('list_stores')).find((store) => store.id === '${id}')?.deposit?.interest_day?.day === 15`,
    'the payout day saved',
  )

  await app.page.eval(`const { mockPostInterest } = await import('/src/shared/api/mock/deposit-interest.ts')
    mockPostInterest('${id}', '1234.56')
    ${REFRESH}
    return true`)
  await app.at('/', { width: 1280 })
  // Earlier flows leave their own to-dos: open the rest («Ещё N») so ours is on screen.
  await app.waitFor(`return document.querySelector('[data-home-todo]') !== null`, 'the to-dos')
  await app.page.eval(`document.querySelector('[data-home-todo-more]')?.click(); return true`)
  await app.waitFor(
    `return document.querySelector('[data-home-interest-check]') !== null`,
    'the question in «Нужно сделать»',
  )
  expect(await app.text('[data-home-interest-check]')).toContain('Q110 cushion')
  await app.click('[data-home-interest-check]')
  await app.waitFor(`return document.querySelector('[data-interest-question]') !== null`, 'the question dialog')
  expect(await app.text('[data-interest-question]')).toContain('Q110 cushion')
  await app.click('[data-interest-fix]')
  await app.type('#interest-check-amount', '1300')
  await app.screenshot('q110-interest-fix-1280')
  await app.click('[data-overlay="interest-check"] [data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-overlay="interest-check"]') === null`, 'the dialog closed')

  const last = await app.page.eval<{ amount: string; booked: string; confirmed: boolean } | null>(
    `${CALL} return (await call('get_deposit_report', { storeId: '${id}' })).last_interest`,
  )
  expect(Number(last?.amount)).toBe(1300)
  expect(last?.booked).toBe('1234.56')
  expect(last?.confirmed).toBe(true)
  await app.waitFor(`return document.querySelector('[data-home-interest-check]') === null`, 'the question gone')

  await app.at(`/stores/${id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-interest-status="checked"]') !== null`, '«проверено»')
  expect(await app.exists('[data-interest-gap]')).toBe(true)
})
