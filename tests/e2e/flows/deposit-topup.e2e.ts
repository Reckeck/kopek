import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

// Owner Q99: a deposit open for top-ups one month after «Открыт» refuses money put in after that, with the core's
// message (the deposit's name and the last day, no raw key), and its terms card says the top-ups are closed.
test('a deposit with a 1-month top-up window opened 3 months ago refuses a transfer today', async ({ app }) => {
  await app.unlock()
  const ids = await app.page.eval<{ deposit: string; card: string }>(`${CALL}
    const bank = await call('create_store', { input: { name: 'Q99 bank', kind: 'bank', color: '', note: '' } })
    const sub = (name, subType) => call('create_store', { input: { name, kind: 'bank', color: '', note: '', parent_id: bank.id,
      sub_type: subType, binding: { asset: ${RUB} } } })
    const card = await sub('Q99 card', 'card')
    const deposit = await sub('Q99 cushion', 'deposit')
    const opened = new Date(); opened.setMonth(opened.getMonth() - 3)
    await call('set_deposit_terms', { input: { store_id: deposit.id, terms: { rates: [{ from: '2026-01-01', rate: '16' }],
      capitalization: 'monthly', opened_at: opened.toISOString().slice(0, 10), term_months: 12, topup_months: 1,
      auto_accrue: false, pds: null } } })
    ${REFRESH}
    return { deposit: deposit.id, card: card.id }`)

  const refusal = await app.page.eval<{ code: string; text: string } | null>(`${CALL}
    const { errorReason } = await import('/src/shared/lib/notify/notify.ts')
    const common = { timestamp: new Date().toISOString(), comment: '', categories: [], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    try {
      await call('add_transaction', { input: { type: 'transfer', common, from: { store: '${ids.card}' }, to: { store: '${ids.deposit}' },
        asset: ${RUB}, amount: '1000', fee: null, network: null, tx_hash: null, debt: null } })
      return null
    } catch (error) {
      return { code: error.code, text: errorReason(error) }
    }`)
  expect(refusal?.code).toBe('DEPOSIT_TOPUP_CLOSED')
  expect(refusal?.text).toContain('Q99 cushion')
  expect(refusal?.text).not.toContain('errors.')

  await app.at(`/stores/${ids.deposit}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-terms-topup]') !== null`, '«Пополнение» in the terms card')
  expect(await app.text('[data-terms-topup]')).toMatch(/closed/i)
  await app.screenshot('q99-deposit-topup-closed-1280')
})
