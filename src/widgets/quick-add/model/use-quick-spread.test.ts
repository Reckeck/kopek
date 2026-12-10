import { flushPromises, mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'

import { emptyQuickForm, type QuickFormState } from '@/features/transaction-create'
import * as ipc from '@/shared/api/ipc'

import { useQuickSpread } from './use-quick-spread'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const quarter: OpPeriod = { kind: 'quarter', start: '2026-10-01', end: '2026-12-31' }
const shares = (amount: string): MonthShare[] => ['2026-10', '2026-11', '2026-12'].map((month) => ({ month, amount }))

function setUp(spread: Spread) {
  const form = ref<QuickFormState>({
    ...emptyQuickForm('payment', 'card'),
    amount: '9000',
    period: quarter,
    periodOwn: true,
    spread,
  })
  const asked = vi
    .spyOn(ipc, 'call')
    .mockImplementation((async (_cmd: string, args?: Record<string, unknown>) =>
      shares(String(Number(args?.amount) / 3))) as typeof ipc.call)
  const host = defineComponent({
    setup: () => useQuickSpread(form, () => rub),
    render: () => null,
  })
  mount(host, { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } })
  return { form, asked }
}

describe('useQuickSpread (B6, P8)', () => {
  it('a changed period drops the spread', async () => {
    const { form } = setUp({ mode: 'manual', shares: shares('3000') })
    form.value.period = { kind: 'year', start: '2026-01-01', end: '2026-12-31' }
    await nextTick()
    expect(form.value.spread).toBeNull()
  })

  it('the same period set again keeps it', async () => {
    const { form } = setUp({ mode: 'manual', shares: shares('3000') })
    form.value.period = { ...quarter }
    await nextTick()
    expect(form.value.spread).toEqual({ mode: 'manual', shares: shares('3000') })
  })

  it('an even spread takes the core’s shares again when the amount changes', async () => {
    const { form, asked } = setUp({ mode: 'even', shares: shares('3000') })
    form.value.amount = '12000'
    await flushPromises()
    await flushPromises()
    expect(asked).toHaveBeenCalledWith('preview_spread', expect.objectContaining({ amount: '12000', mode: 'even' }))
    expect(form.value.spread).toEqual({ mode: 'even', shares: shares('4000') })
  })

  it('a foreign payment spreads its charge, the amount stored in the operation, not the price', async () => {
    const { form, asked } = setUp({ mode: 'even', shares: shares('3000') })
    form.value.amount = '1200'
    form.value.priceCode = 'thb'
    form.value.charged = '36'
    await flushPromises()
    await flushPromises()
    expect(asked).toHaveBeenCalledWith('preview_spread', expect.objectContaining({ amount: '36', mode: 'even' }))
    expect(form.value.spread).toEqual({ mode: 'even', shares: shares('12') })
  })
})
