import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { mockSettings } from '@/shared/api/mock/vault-data'
import { useSettingsStore } from '@/shared/store/settings'

import { ADVANCED_ROUTES } from './app-level'
import { AREA_IDS, areaIdOf, areaOfLocation, resolveArea, useAreas, withoutHiddenAreas } from './areas'
import { BUSINESS_MODULE_ROUTES } from './modules'

function settingsWith(patch: Partial<Settings>) {
  const settings = useSettingsStore()
  settings.vault = { ...mockSettings, ...patch }
  return settings
}

describe('areas', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('names the area of a location, by route or by view', () => {
    expect(areaOfLocation('automations')).toBe('advanced')
    expect(areaOfLocation('notifications', { view: 'alerts' })).toBe('advanced')
    expect(areaOfLocation('notifications')).toBeNull()
    expect(areaOfLocation('money-operations', { view: 'taxes' })).toBe('advanced')
    expect(areaOfLocation('money-operations', { view: 'calendar' })).toBeNull()
    expect(areaOfLocation('money-taxes')).toBe('business')
    expect(areaOfLocation('money-upcoming', { view: 'utilities' })).toBe('property')
    expect(areaOfLocation('money-upcoming')).toBeNull()
    expect(areaOfLocation('dashboard')).toBeNull()
    for (const name of [...ADVANCED_ROUTES, ...BUSINESS_MODULE_ROUTES])
      expect(areaOfLocation(name), name).not.toBeNull()
  })

  it('reads an ?area= value only when it names an area', () => {
    for (const area of AREA_IDS) expect(areaIdOf(area)).toBe(area)
    expect(areaIdOf('crypto')).toBeNull()
    expect(areaIdOf(undefined)).toBeNull()
  })

  it('draws nothing gated before the settings arrive, and ungated screens always', () => {
    const areas = useAreas()
    expect(areas.known.value).toBe(false)
    expect(areas.shown('automations')).toBe(false)
    expect(areas.shown('money-taxes')).toBe(false)
    expect(areas.shown('money-operations', { view: 'taxes' })).toBe(false)
    expect(areas.shown('money-operations', { view: 'calendar' })).toBe(true)
    expect(areas.shown('dashboard')).toBe(true)
  })

  it('hides the advanced screens at the simple level and the modules switched off', () => {
    settingsWith({ ui_level: 'simple', business_module_off: true, property_module_off: false })
    const areas = useAreas()
    expect(areas.known.value).toBe(true)
    expect(areas.shown('automations')).toBe(false)
    expect(areas.shown('money-operations', { view: 'bonuses' })).toBe(false)
    expect(areas.shown('money-taxes')).toBe(false)
    expect(areas.shown('money-upcoming', { view: 'utilities' })).toBe(true)
    expect(areas.shown('money-operations')).toBe(true)
  })

  it('shows everything at the advanced level with the modules on', () => {
    settingsWith({ ui_level: 'advanced', business_module_off: false, property_module_off: false })
    const areas = useAreas()
    for (const name of [...ADVANCED_ROUTES, ...BUSINESS_MODULE_ROUTES]) expect(areas.shown(name), name).toBe(true)
  })

  it('answers a guard from the settings', async () => {
    settingsWith({ ui_level: 'simple', business_module_off: false })
    expect(await resolveArea('advanced')).toBe(false)
    expect(await resolveArea('business')).toBe(true)
  })
})

describe('withoutHiddenAreas', () => {
  const entries = [
    { id: 'board', points: [{ route: 'money-taxes' }] },
    { id: 'utilities', points: [{ route: 'money-utilities' }, { route: 'dashboard' }] },
    { id: 'automations', points: [{ route: 'automations' }] },
    { id: 'plain', points: [{ route: 'dashboard' }] },
  ]
  const all = { advanced: true, business: true, property: true }

  it('keeps everything while every area is on', () => {
    expect(withoutHiddenAreas(entries, all)).toEqual(entries)
  })

  it('drops the points of an area that is off, and an entry left with none', () => {
    const kept = withoutHiddenAreas(entries, { advanced: false, business: false, property: false })
    expect(kept.map((entry) => entry.id)).toEqual(['utilities', 'plain'])
    expect(kept[0]?.points).toEqual([{ route: 'dashboard' }])
  })

  it('hides one area at a time', () => {
    expect(withoutHiddenAreas(entries, { ...all, business: false }).map((entry) => entry.id)).not.toContain('board')
    expect(withoutHiddenAreas(entries, { ...all, advanced: false }).map((entry) => entry.id)).not.toContain(
      'automations',
    )
  })
})
