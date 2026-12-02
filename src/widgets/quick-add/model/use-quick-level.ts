import { type Ref, computed, ref } from 'vue'

import { categoryPeriodRule } from '@/entities/operation-period'
import { hasPeriod, type QuickFormState } from '@/features/transaction-create'
import { useCategories } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { useModule } from '@/shared/lib/modules'

import { type HeldFields, heldFieldsOf, hiddenMoreFields, quickFieldsShown } from '../lib/quick-levels'
import type { QuickMore } from '../lib/quick-more'

/**
 * Which advanced fields Quick add draws (spec app-levels). `hold` reads what an operation being edited already holds
 * when it opens, so those fields stay at the simple level (D2) and do not vanish while the user empties them.
 */
export function useQuickLevel(form: Ref<QuickFormState>, more: Ref<QuickMore>, cashbackRule: () => boolean) {
  const areas = useAreas()
  const property = useModule('property')
  const categories = useCategories()
  const held = ref<HeldFields>({})
  const context = computed(() => ({
    cashbackRule: cashbackRule(),
    periodRule: hasPeriod(form.value.kind) && categoryPeriodRule(form.value.categories, categories.data.value) !== null,
    propertyModule: property.on.value,
    propertyLinked: more.value.propertyId !== '',
  }))
  const level = computed(() =>
    quickFieldsShown(
      { known: areas.known.value, advanced: areas.on.value.advanced },
      held.value,
      form.value,
      context.value,
    ),
  )
  const hiddenMore = computed(() => hiddenMoreFields(level.value))
  const hold = (editing: boolean, more: QuickMore) => (held.value = editing ? heldFieldsOf(form.value, more) : {})
  return { level, hiddenMore, hold }
}
