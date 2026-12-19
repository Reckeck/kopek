import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { mockSettings } from '@/shared/api/mock/vault-data'
import { AREA_OFF_ROUTE } from '@/shared/lib/areas'
import { useSettingsStore } from '@/shared/store/settings'

import { areaOffRoute, guardAreas } from './areas.routes'

const page = { render: () => null }
const NAMES = ['dashboard', 'automations', 'money-taxes', 'money-upcoming', 'money-operations']

function guardedRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...NAMES.map((name) => ({ path: name === 'dashboard' ? '/' : `/${name}`, name, component: page })),
      { path: '/area-off', name: AREA_OFF_ROUTE, component: page },
    ],
  })
  guardAreas(router)
  return router
}

describe('area guard', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('names the route the explain screen answers on', () => {
    expect(areaOffRoute.name).toBe(AREA_OFF_ROUTE)
  })

  it('answers a hidden area with the explain screen and the way back, without redirecting data away', async () => {
    useSettingsStore().vault = {
      ...mockSettings,
      ui_level: 'simple',
      business_module_off: true,
      property_module_off: true,
    }
    const router = guardedRouter()
    await router.push('/automations')
    expect(router.currentRoute.value.name).toBe(AREA_OFF_ROUTE)
    expect(router.currentRoute.value.query).toEqual({ area: 'advanced', from: '/automations' })
    await router.push('/money-taxes')
    expect(router.currentRoute.value.query).toEqual({ area: 'business', from: '/money-taxes' })
    await router.push('/money-upcoming?view=utilities')
    expect(router.currentRoute.value.query).toEqual({ area: 'property', from: '/money-upcoming?view=utilities' })
    await router.push('/money-operations?view=taxes')
    expect(router.currentRoute.value.query.area).toBe('advanced')
  })

  it('lets everything else through, and everything once the area is on', async () => {
    useSettingsStore().vault = { ...mockSettings, ui_level: 'simple', business_module_off: true }
    const router = guardedRouter()
    await router.push('/money-operations?view=calendar')
    expect(router.currentRoute.value.name).toBe('money-operations')
    await router.push('/money-upcoming')
    expect(router.currentRoute.value.name).toBe('money-upcoming')
    useSettingsStore().vault = {
      ...mockSettings,
      ui_level: 'advanced',
      business_module_off: false,
      property_module_off: false,
    }
    for (const path of [
      '/automations',
      '/money-taxes',
      '/money-upcoming?view=utilities',
      '/money-operations?view=taxes',
    ]) {
      await router.push(path)
      expect(router.currentRoute.value.fullPath).toBe(path)
    }
  })
})
