import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { mockSettings } from '@/shared/api/mock/vault-data'
import { useSettingsStore } from '@/shared/store/settings'

import { isAdvancedLocation } from './app-level'
import { isCryptoModuleLocation } from './crypto-module'
import {
  BUSINESS_MODULE_ROUTES,
  MODULE_AREAS,
  type ModuleName,
  moduleOfLocation,
  moduleOn,
  resolveModule,
  useModule,
} from './modules'

const MODULES: ModuleName[] = ['business', 'property']

describe('modules', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('maps a location to its module, by route or by view', () => {
    expect(moduleOfLocation('money-taxes')).toBe('business')
    expect(moduleOfLocation('documents')).toBe('business')
    expect(moduleOfLocation('money-regular', { view: 'utilities' })).toBe('property')
    expect(moduleOfLocation('money-regular', { view: 'reminders' })).toBeNull()
    expect(moduleOfLocation('money-regular')).toBeNull()
    expect(moduleOfLocation('dashboard')).toBeNull()
  })

  it('lists each route once and in one area only', () => {
    expect(new Set(BUSINESS_MODULE_ROUTES).size).toBe(BUSINESS_MODULE_ROUTES.length)
    for (const name of BUSINESS_MODULE_ROUTES) {
      expect(isAdvancedLocation(name)).toBe(false)
      expect(isCryptoModuleLocation(name)).toBe(false)
      expect(MODULES.filter((module) => moduleOfLocation(name) === module)).toEqual(['business'])
    }
    for (const module of MODULES) {
      for (const view of MODULE_AREAS[module].views) {
        expect(isAdvancedLocation(view.route, { [view.key]: view.value })).toBe(false)
        expect(isCryptoModuleLocation(view.route, { [view.key]: view.value })).toBe(false)
      }
    }
  })

  it('is on unless the vault switched it off, and off before the settings arrive', () => {
    expect(moduleOn('business', null)).toBe(false)
    expect(moduleOn('business', undefined)).toBe(false)
    expect(moduleOn('business', { ...mockSettings, business_module_off: false })).toBe(true)
    expect(moduleOn('business', { ...mockSettings, business_module_off: true })).toBe(false)
    const property = { ...mockSettings, business_module_off: true, property_module_off: false }
    expect(moduleOn('property', property)).toBe(true)
    expect(moduleOn('business', property)).toBe(false)
  })

  it('reports known only once the settings have arrived, so nothing flashes', () => {
    const settings = useSettingsStore()
    const business = useModule('business')
    expect(business.known.value).toBe(false)
    expect(business.on.value).toBe(false)
    settings.vault = { ...mockSettings, business_module_off: false }
    expect(business.known.value).toBe(true)
    expect(business.on.value).toBe(true)
    settings.vault = { ...mockSettings, business_module_off: true }
    expect(business.on.value).toBe(false)
    expect(business.known.value).toBe(true)
  })

  it('answers a guard from the loaded settings', async () => {
    const settings = useSettingsStore()
    settings.vault = { ...mockSettings, property_module_off: true }
    expect(await resolveModule('property')).toBe(false)
    expect(await resolveModule('business')).toBe(true)
  })
})
