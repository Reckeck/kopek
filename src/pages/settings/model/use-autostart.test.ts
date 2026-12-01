import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const platform = { isDesktop: ref(false) }
vi.mock('@/shared/lib/platform', () => ({ usePlatform: () => platform }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@tanstack/vue-query', () => ({
  useQuery: () => ({ data: ref(false) }),
  useMutation: () => ({}),
  useQueryClient: () => ({}),
}))

import { useAutostart } from './use-autostart'

describe('useAutostart', () => {
  it('is not available on a phone, available on a desktop', () => {
    platform.isDesktop.value = false
    const autostart = useAutostart()
    expect(autostart.available.value).toBe(false)
    platform.isDesktop.value = true
    expect(autostart.available.value).toBe(true)
  })
})
