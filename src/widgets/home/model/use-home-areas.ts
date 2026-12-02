import { computed } from 'vue'

import { useAreas } from '@/shared/lib/areas'

import type { HomeAreas } from '../lib/home-level'

/** Which areas Home may draw from: all `false` until the vault settings have arrived, so gated rows wait (rule 17). */
export function useHomeAreas() {
  const areas = useAreas()
  return computed<HomeAreas>(() => areas.on.value)
}
