import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'

import {
  emptyPropertyDraft,
  type PropertyDraft,
  propertyErrors,
  propertyFieldsOf,
  propertyInfoOf,
  propertyKindOf,
} from '@/entities/store'
import { parseDecimal } from '@/shared/lib/decimal'
import { integerInRange, nonNegativeAmount, required } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'

import type { NewAccountKindInfo } from '../lib/account-kinds'

/** The form's checks of a property's optional fields: amounts not below zero, whole numbers in range. */
export const PROPERTY_CHECKS = { amount: nonNegativeAmount, whole: integerInRange }

/** A rented home (Q100): no purchase. */
const isRentedDraft = (draft: PropertyDraft) => !propertyFieldsOf(propertyKindOf(draft.category), draft.rented).purchase

/** How a new property's purchase is recorded (Q94): paid from a wallet, or only counted with no money moved. */
export type PurchasePay = 'wallet' | 'none'
export interface PurchaseChoice {
  pay: PurchasePay
  fromId: string
}

/**
 * «Имущество» of «Новый счёт» (owner Q75): the kind and its fields, empty again for every new form; `errors` joins
 * the form's checks, `withProperty` puts the property into the `create_store` input. A price above zero (Q94) asks
 * how the purchase is recorded: from a wallet (`purchase_from`) or without taking money from any.
 */
export function useNewProperty(info: MaybeRefOrGetter<NewAccountKindInfo>) {
  const settings = useSettingsStore()
  const on = computed(() => toValue(info).kind === 'property')
  const draft = ref<PropertyDraft>(emptyPropertyDraft(settings.baseCurrency))
  const purchase = ref<PurchaseChoice>({ pay: 'none', fromId: '' })
  watch(
    () => toValue(info),
    () => {
      draft.value = emptyPropertyDraft(settings.baseCurrency)
      purchase.value = { pay: 'none', fromId: '' }
    },
  )
  /** A purchase price above zero: the account comes with its purchase operation; a rented home has none (Q100). */
  const priced = computed(
    () => on.value && !isRentedDraft(draft.value) && Number(parseDecimal(draft.value.purchasePrice.trim()) ?? 0) > 0,
  )
  const fromWallet = computed(() => priced.value && purchase.value.pay === 'wallet')
  /** Off for other kinds: every property field passes. */
  const errors = () => {
    const found = {
      ...propertyErrors(draft.value, PROPERTY_CHECKS),
      purchaseFrom: fromWallet.value ? required(purchase.value.fromId, 'pickStore') : null,
    }
    if (on.value) return found
    return Object.fromEntries(Object.keys(found).map((field) => [field, null])) as typeof found
  }
  const withProperty = (input: CreateStoreInput): CreateStoreInput => {
    if (!on.value) return input
    const withInfo = { ...input, property: propertyInfoOf(draft.value) }
    return fromWallet.value ? { ...withInfo, purchase_from: purchase.value.fromId } : withInfo
  }
  return { on, draft, purchase, priced, errors, withProperty }
}
