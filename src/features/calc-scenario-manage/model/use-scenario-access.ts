import { type MaybeRefOrGetter, computed, toValue } from 'vue'

import { useScenarios } from './use-scenarios'

/**
 * Whether the calculator offers saved scenarios (spec app-levels): the advanced level always; the simple level only
 * while the vault already has some, so a saved run stays reachable (D2) and nothing new is started.
 */
export function useScenarioAccess(advanced: MaybeRefOrGetter<boolean>) {
  const { scenarios } = useScenarios()
  return computed(() => toValue(advanced) || scenarios.value.length > 0)
}
