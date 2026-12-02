import type { RouteRecordRaw, Router } from 'vue-router'

import { AREA_OFF_ROUTE, areaOfLocation, resolveArea } from '@/shared/lib/areas'

/** What a hidden area is and the switch that turns it on (spec app-levels D2, D6); `?area=` names it, `?from=` the way back. */
export const areaOffRoute: RouteRecordRaw = {
  path: 'area-off',
  name: 'area-off',
  component: () => import('@/pages/area-off').then((page) => page.AreaOffPage),
  meta: { i18n: 'areaOff.title' },
}

/**
 * A screen of the advanced level, «Бизнес» or «Имущество» (or its view of another page) opens only while its area is
 * on; otherwise the explain screen, with where the user was going in `?from=`. Data is never hidden by this (D2): an
 * old link is answered, not dropped. A locked vault answers nothing here: the unlock guard decides.
 */
export function guardAreas(router: Router) {
  router.beforeEach(async (to) => {
    const area = areaOfLocation(to.name, to.query)
    if (!area) return true
    const on = await resolveArea(area)
    return on === false ? { name: AREA_OFF_ROUTE, query: { area, from: to.fullPath } } : true
  })
}
