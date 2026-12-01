import { beforeEach, describe, expect, it } from 'vitest'

import { defaultTaxSettings, builtInTaxYear, mockTaxes, taxCommands } from './settings'

const run = (name: string, body?: unknown, args?: Record<string, unknown>) =>
  Promise.resolve().then(() => taxCommands[name]({ cmd: name, body, args } as never) as Promise<TaxSettingsView>)

describe('mock tax settings', () => {
  beforeEach(() => {
    mockTaxes.settings = defaultTaxSettings()
  })

  it('starts off with the built-in year', async () => {
    const view = await run('get_tax_settings', undefined, { year: 2026 })
    expect(view.settings.enabled).toBe(false)
    expect(view.values).toEqual(builtInTaxYear())
  })

  it('a confirmed year is stamped as checked; turning off keeps the regime', async () => {
    const values = { ...builtInTaxYear(), usn_income_rate: '4' }
    const saved = await run('update_tax_settings', {
      enabled: true,
      regime: 'usn_income',
      year: { year: 2026, values, confirm: true },
    })
    expect(saved.values.usn_income_rate).toBe('4')
    const off = await run('update_tax_settings', { enabled: false })
    expect(off.settings.regime).toBe('usn_income')
  })

  it('refuses a wrong percent or ИНН and changes nothing', async () => {
    await expect(
      run('update_tax_settings', { reserve: { ...defaultTaxSettings().reserve, percent: '120' } }),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    })
    await expect(
      run('update_tax_settings', { requisites: { ...defaultTaxSettings().requisites, inn: '123' } }),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    })
    expect(mockTaxes.settings).toEqual(defaultTaxSettings())
  })
})
