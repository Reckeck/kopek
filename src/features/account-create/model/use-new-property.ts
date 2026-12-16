import { useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'

import type { PendingAttachment } from '@/features/attachment-edit/@x/account-create'
import {
  emptyPropertyDraft,
  type PropertyDraft,
  propertyErrors,
  propertyFieldsOf,
  propertyInfoOf,
  propertyKindOf,
} from '@/entities/store'
import {
  emptyRentTerms,
  noRentErrors,
  rentCurrencyDefault,
  type RentTermsDraft,
  rentTermsErrors,
} from '@/features/utility-edit/@x/account-create'
import { call } from '@/shared/api/ipc'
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
  /** The rent starts in the money of the vault's latest rent, else the budget's (`rentCurrencyDefault`). */
  const rents = useQuery({
    queryKey: ['utilities'],
    queryFn: () => call<UtilityItem[]>('list_utility_items'),
    enabled: on,
  })
  const rentCurrency = () =>
    rentCurrencyDefault(rents.data.value, settings.vault?.budget_currency, settings.baseCurrency)
  const rent = ref<RentTermsDraft>(emptyRentTerms(rentCurrency()))
  const pages = ref<PendingAttachment[]>([])
  // The list may arrive after the form: an untouched rent takes its currency then.
  watch(
    () => rents.data.value,
    () => {
      if (!rent.value.amount.trim()) rent.value.currency = rentCurrency()
    },
  )
  watch(
    () => toValue(info),
    () => {
      draft.value = emptyPropertyDraft(settings.baseCurrency)
      purchase.value = { pay: 'none', fromId: '' }
      rent.value = emptyRentTerms(rentCurrency())
      pages.value = []
    },
  )
  /** A purchase price above zero: the account comes with its purchase operation; a rented home has none (Q100). */
  const priced = computed(
    () => on.value && !isRentedDraft(draft.value) && Number(parseDecimal(draft.value.purchasePrice.trim()) ?? 0) > 0,
  )
  /** A property that has a purchase at all (not a rented home): «Записать покупку» is drawn, idle without a price. */
  const buys = computed(() => on.value && !isRentedDraft(draft.value))
  const fromWallet = computed(() => priced.value && purchase.value.pay === 'wallet')
  /** A rented home asks for its rent too (owner 07.12, once): the amount and the day are required, the rest is not. */
  const rented = computed(() => on.value && isRentedDraft(draft.value))
  /** Off for other kinds: every property field passes. */
  const errors = () => {
    const found = {
      ...propertyErrors(draft.value, PROPERTY_CHECKS),
      purchaseFrom: fromWallet.value ? required(purchase.value.fromId, 'pickStore') : null,
      ...(rented.value ? rentTermsErrors(rent.value) : noRentErrors()),
    }
    if (on.value) return found
    return Object.fromEntries(Object.keys(found).map((field) => [field, null])) as typeof found
  }
  const withProperty = (input: CreateStoreInput): CreateStoreInput => {
    if (!on.value) return input
    // A rented home's address, area and currency are the rent block's; its utilities are paid on the rent's day.
    const facts: PropertyDraft = rented.value
      ? {
          ...draft.value,
          address: rent.value.address,
          area: rent.value.area,
          currency: rent.value.currency,
          payDay: rent.value.dueDay === null ? '' : String(rent.value.dueDay),
        }
      : draft.value
    const withInfo = {
      ...input,
      property: propertyInfoOf(facts),
      contact_id: rented.value ? rent.value.contactId || null : input.contact_id,
    }
    return fromWallet.value ? { ...withInfo, purchase_from: purchase.value.fromId } : withInfo
  }
  /** The rent to create with the home; `null` for any other kind. */
  const rentToCreate = () => (rented.value ? rent.value : null)
  return { on, draft, purchase, rent, pages, priced, buys, errors, withProperty, rentToCreate }
}
