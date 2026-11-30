import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'

import { useReportBasisStore } from './report-basis'
import { useSettingsStore } from './settings'

describe('report basis store', () => {
  it('reads by period by default and keeps a switch for the session', () => {
    setActivePinia(createPinia())
    const store = useReportBasisStore()
    expect(store.basis).toBe('period')
    store.set('money_date')
    expect(store.basis).toBe('money_date')
    expect(useReportBasisStore().basis).toBe('money_date')
  })

  it('starts by period again in a fresh session and stores nothing in the browser', () => {
    setActivePinia(createPinia())
    useReportBasisStore().set('money_date')
    setActivePinia(createPinia())
    expect(useReportBasisStore().basis).toBe('period')
    expect(JSON.stringify({ ...localStorage })).not.toContain('money_date')
  })

  it('follows the vault’s choice once the settings load (BQ4)', async () => {
    setActivePinia(createPinia())
    const store = useReportBasisStore()
    expect(store.basis).toBe('period')
    useSettingsStore().vault = { report_basis: 'money_date' } as Settings
    await Promise.resolve()
    expect(store.basis).toBe('money_date')
  })
})
