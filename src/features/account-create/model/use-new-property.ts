import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'

import { emptyPropertyDraft, type PropertyDraft, propertyErrors, propertyInfoOf } from '@/entities/store'
import { integerInRange, nonNegativeAmount } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'

import type { NewAccountKindInfo } from '../lib/account-kinds'

/** The form's checks of a property's optional fields: amounts not below zero, whole numbers in range. */
export const PROPERTY_CHECKS = { amount: nonNegativeAmount, whole: integerInRange }

/**
 * «Имущество» of «Новый счёт» (owner Q75): the kind and its fields, empty again for every new form; `errors` joins
 * the form's checks, `withProperty` puts the property into the `create_store` input.
 */
export function useNewProperty(info: MaybeRefOrGetter<NewAccountKindInfo>) {
  const settings = useSettingsStore()
  const on = computed(() => toValue(info).kind === 'property')
  const draft = ref<PropertyDraft>(emptyPropertyDraft(settings.baseCurrency))
  watch(
    () => toValue(info),
    () => (draft.value = emptyPropertyDraft(settings.baseCurrency)),
  )
  /** Off for other kinds: every property field passes. */
  const errors = () => {
    const found = propertyErrors(draft.value, PROPERTY_CHECKS)
    if (on.value) return found
    return Object.fromEntries(Object.keys(found).map((field) => [field, null])) as typeof found
  }
  const withProperty = (input: CreateStoreInput): CreateStoreInput =>
    on.value ? { ...input, property: propertyInfoOf(draft.value) } : input
  return { on, draft, errors, withProperty }
}
