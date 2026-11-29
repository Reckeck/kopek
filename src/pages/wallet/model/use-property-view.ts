import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { propertyKindOf } from '@/entities/store'
import { getPropertyIcon } from '@/shared/lib/store-icons'

/**
 * What a property's page shows of its kind (owner Q75): the kind's icon and the line «Квартира · Жильё · ул. Ленина, 5»
 * (a car: «Машина · Kia Rio · 2019») over its sum, and which kind-specific cards it gets. Nothing for other accounts
 * or a property's sub-account.
 */
export function usePropertyView(store: Ref<Store | undefined>) {
  const { t } = useI18n()
  const info = computed(() =>
    store.value?.kind === 'property' && !store.value.parent_id ? store.value.property : null,
  )
  const kind = computed(() => (info.value ? propertyKindOf(info.value.category) : null))
  const icon = computed(() => (info.value ? getPropertyIcon(info.value.category) : undefined))
  const label = computed(() => {
    if (!info.value || !kind.value || !store.value) return null
    const car = info.value.car
    const detail =
      kind.value === 'car' ? [car?.model, car?.year].filter(Boolean).join(' · ') : info.value.address.trim()
    const name = store.value.name.trim()
    const kindLabel = t(`propertyCategory.${kind.value}`)
    // «Машина · Машина» says nothing twice: the kind only when the name does not already say it.
    const shownKind = kindLabel.toLowerCase() === name.toLowerCase() ? null : kindLabel
    return [name, shownKind, detail].filter(Boolean).join(' · ')
  })
  return {
    kind,
    icon,
    label,
    isHome: computed(() => kind.value === 'flat'),
    isCar: computed(() => kind.value === 'car'),
  }
}
