import { describe, expect, it, vi } from 'vitest'

const replace = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { tab: 'a', day: '2026-11-03' } }),
  useRouter: () => ({ replace }),
}))

const { useQueryPatch } = await import('./query-patch')

describe('useQueryPatch', () => {
  it('lands the changes of one tick in one replace over the current query', async () => {
    const patch = useQueryPatch()
    patch({ month: '2026-12', day: undefined })
    patch({ day: '2026-12-01' })
    await Promise.resolve()
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ query: { tab: 'a', month: '2026-12', day: '2026-12-01' } })
  })
})
