import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { mockSettings } from '@/shared/api/mock/vault-data'
import { useSettingsStore } from '@/shared/store/settings'

import {
  ADVANCED_ROUTES,
  ADVANCED_VIEWS,
  appLevelOf,
  isAdvancedLocation,
  resolveAdvanced,
  useAppLevel,
} from './app-level'

describe('app level', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('reads an unstored level as advanced, so an old vault loses nothing', () => {
    expect(appLevelOf(null)).toBe('advanced')
    expect(appLevelOf(undefined)).toBe('advanced')
    expect(appLevelOf('simple')).toBe('simple')
    expect(appLevelOf('advanced')).toBe('advanced')
  })

  it('knows the advanced routes and views, and no simple one', () => {
    for (const name of ADVANCED_ROUTES) expect(isAdvancedLocation(name)).toBe(true)
    for (const view of ADVANCED_VIEWS) expect(isAdvancedLocation(view.route, { [view.key]: view.value })).toBe(true)
    for (const name of [
      'dashboard',
      'money',
      'money-upcoming',
      'notifications',
      'contacts',
      'wallet',
      'money-review',
    ]) {
      expect(isAdvancedLocation(name)).toBe(false)
    }
    expect(isAdvancedLocation('money-operations')).toBe(false)
    expect(isAdvancedLocation('money-operations', { view: 'calendar' })).toBe(false)
    expect(isAdvancedLocation('money-operations', { view: 'taxes' })).toBe(true)
    expect(isAdvancedLocation(undefined)).toBe(false)
  })

  it('lists each route once', () => {
    expect(new Set(ADVANCED_ROUTES).size).toBe(ADVANCED_ROUTES.length)
  })

  it('is unknown, and not advanced, until the settings arrive', () => {
    const settings = useSettingsStore()
    const state = useAppLevel()
    expect(state.known.value).toBe(false)
    expect(state.level.value).toBeNull()
    expect(state.advanced.value).toBe(false)

    settings.vault = { ...mockSettings, ui_level: 'simple' }
    expect(state.known.value).toBe(true)
    expect(state.level.value).toBe('simple')
    expect(state.advanced.value).toBe(false)

    settings.vault = { ...mockSettings, ui_level: 'advanced' }
    expect(state.advanced.value).toBe(true)

    settings.vault = { ...mockSettings, ui_level: null }
    expect(state.level.value).toBe('advanced')
  })

  it('answers a guard from the loaded settings', async () => {
    const settings = useSettingsStore()
    settings.vault = { ...mockSettings, ui_level: 'simple' }
    expect(await resolveAdvanced()).toBe(false)
    settings.vault = { ...mockSettings, ui_level: 'advanced' }
    expect(await resolveAdvanced()).toBe(true)
  })
})
