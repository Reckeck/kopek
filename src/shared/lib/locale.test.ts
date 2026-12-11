import { beforeEach, describe, expect, it, vi } from 'vitest'

const pending = vi.hoisted(() => new Map<string, () => void>())
const locale = vi.hoisted(() => ({ value: 'en' }))

vi.mock('@/shared/config/i18n', () => ({
  detectLocalePreference: () => 'en',
  i18n: { global: { locale } },
  loadLocale: (name: string) => new Promise<void>((done) => pending.set(name, done)),
  persistLocale: () => {},
  resolveLocale: (pref: string) => pref,
}))

import { activeLocale, applyLocale } from './locale'

describe('applyLocale', () => {
  beforeEach(() => pending.clear())

  it('keeps the language chosen last when an earlier one finishes loading after it', async () => {
    const first = applyLocale('en')
    const second = applyLocale('ru')
    pending.get('ru')?.()
    await second
    pending.get('en')?.()
    await first
    expect(activeLocale.value).toBe('ru')
    expect(locale.value).toBe('ru')
  })
})
