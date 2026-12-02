import { computed } from 'vue'
import type { LocationQuery } from 'vue-router'

import {
  ADVANCED_AREA,
  isAdvancedLocation,
  resolveAdvanced,
  useAppLevel,
  useAppLevelSwitch,
} from '@/shared/lib/app-level'
import { type GatedArea, withoutHiddenArea } from '@/shared/lib/gated-area'
import {
  MODULE_AREAS,
  type ModuleName,
  moduleOfLocation,
  resolveModule,
  useModule,
  useModuleSwitch,
} from '@/shared/lib/modules'

/**
 * The areas a vault setting can hide (spec app-levels D6): the advanced level and the modules «Бизнес» and
 * «Имущество». The crypto module has its own rule (`crypto-module.ts`). A location belongs to one area at most.
 */
export type AreaId = 'advanced' | ModuleName

export const AREA_IDS: readonly AreaId[] = ['advanced', 'business', 'property']

/** The screen a hidden area's route leads to: what the area is and the switch that turns it on. */
export const AREA_OFF_ROUTE = 'area-off'

/** An `?area=` value that names an area. */
export function areaIdOf(value: unknown): AreaId | null {
  return AREA_IDS.find((area) => area === value) ?? null
}

/** The area a location belongs to (its route, or its view of another page), if any. */
export function areaOfLocation(name: unknown, query?: LocationQuery): AreaId | null {
  if (isAdvancedLocation(name, query)) return 'advanced'
  return moduleOfLocation(name, query)
}

/** The same answer for a navigation guard; `null` for a locked vault, which the unlock guard decides. */
export function resolveArea(area: AreaId): Promise<boolean | null> {
  return area === 'advanced' ? resolveAdvanced() : resolveModule(area)
}

/**
 * Which areas show. `known`: the vault settings have arrived; before that nothing gated is shown, so a row that
 * belongs to an area is not drawn yet and the layout does not jump when it appears (rule 17).
 */
export function useAreas() {
  const level = useAppLevel()
  const business = useModule('business')
  const property = useModule('property')
  const known = level.known
  const on = computed<Record<AreaId, boolean>>(() => ({
    advanced: level.advanced.value,
    business: business.on.value,
    property: property.on.value,
  }))

  /** Whether a screen, a row or a view at this location is drawn: not gated, or its area is on. */
  function shown(name: unknown, query?: LocationQuery): boolean {
    const area = areaOfLocation(name, query)
    return area === null || (known.value && on.value[area])
  }
  return { known, on, shown }
}

/** Turn an area on; nothing in the data changes. */
export function useAreaSwitch() {
  const level = useAppLevelSwitch()
  const modules = { business: useModuleSwitch('business'), property: useModuleSwitch('property') }
  const pending = computed(
    () => level.isPending.value || Object.values(modules).some((mutation) => mutation.isPending.value),
  )
  function turnOn(area: AreaId) {
    if (area === 'advanced') level.mutate('advanced')
    else modules[area].mutate(true)
  }
  return { pending, turnOn }
}

const AREAS: Record<AreaId, GatedArea> = { advanced: ADVANCED_AREA, ...MODULE_AREAS }

/**
 * «Что нового» without what points at a hidden area (the advanced level, «Бизнес», «Имущество»): their points go,
 * and an entry left with none goes too. The crypto module has its own rule (`withoutHiddenModule`).
 */
export function withoutHiddenAreas<Entry extends { points: { route?: string }[] }>(
  entries: readonly Entry[],
  on: Readonly<Record<AreaId, boolean>>,
): Entry[] {
  return AREA_IDS.reduce<Entry[]>((kept, area) => withoutHiddenArea(kept, AREAS[area], on[area]), [...entries])
}
