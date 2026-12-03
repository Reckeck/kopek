import { type ComputedRef, computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import type { ModuleName } from '@/shared/lib/modules'

/**
 * Whether the vault holds data of a module, for the «есть данные» mark in Settings › «Уровень и модули». The answer
 * is the backend's `get_module_data` (the rules of the first-open settle: tax settings, exports and payments, documents,
 * business accounts; utilities, meter readings, property accounts), so the mark is exact.
 */
export function useModuleData(): Record<ModuleName, ComputedRef<boolean>> {
  const data = useQuery({
    queryKey: ['module-data'],
    queryFn: () => call<ModuleData>('get_module_data'),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
  return {
    business: computed(() => data.data.value?.business ?? false),
    property: computed(() => data.data.value?.property ?? false),
  }
}
