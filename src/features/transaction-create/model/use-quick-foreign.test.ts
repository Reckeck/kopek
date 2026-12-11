import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createApp, effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { useMarketRate } from '@/entities/currency'

vi.mock('@/shared/api/ipc', () => ({ call: vi.fn() }))

describe('a market rate between two currencies (strict)', () => {
  beforeEach(() => vi.mocked(call).mockReset())

  it('is no rate while the new pair loads, not the previous currency one', async () => {
    const answers: Record<string, () => Promise<unknown>> = {
      thb: () => Promise.resolve({ amount: '35.7' }),
      aud: () => new Promise(() => {}),
    }
    vi.mocked(call).mockImplementation(((_name: string, args?: { input?: { to: string } }) =>
      answers[args?.input?.to ?? 'thb']()) as never)
    const app = createApp({})
    app.use(VueQueryPlugin, { queryClient: new QueryClient() })
    const price = ref('thb')
    const rate = app.runWithContext(() =>
      effectScope().run(() =>
        useMarketRate(
          () => price.value,
          () => 'usdt',
          () => '2026-12-01T10:00',
          { strict: true },
        ),
      ),
    )
    if (!rate) throw new Error('no scope')
    await vi.waitFor(() => expect(rate.value).toBe('35.7'))
    price.value = 'aud'
    await nextTick()
    await new Promise((done) => setTimeout(done, 20))
    expect(rate.value).toBeNull()
  })
})
