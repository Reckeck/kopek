import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { decimalMul } from '@/shared/lib/decimal'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'

import { ME } from '../lib/event-rows'
import { splitPreview } from '../lib/split-preview'
import type { SharedEventData } from './use-shared-event'

/** «Поровну / Этим людям / По штукам» (board 850764). */
export type SplitMode = 'equal' | 'some' | 'units'

/**
 * The fields of «Покупка» (boards 850764, 1012030): the sum, what it is, who bought, how it is shared and — when I paid —
 * the wallet it came from (the backend needs it; the board has no such row). `itemId` edits an item's first purchase, or
 * buys a planned item that has none yet.
 */
export function usePurchaseForm(open: Ref<boolean>, data: SharedEventData, itemId: Ref<string>) {
  const { t } = useI18n()
  const amount = ref('')
  const title = ref('')
  const buyer = ref(ME)
  const storeId = ref('')
  const mode = ref<SplitMode>('equal')
  const picked = ref<string[]>([])
  const units = ref<Record<string, string>>({})

  const item = computed(() => data.event.value?.items.find((entry) => entry.id === itemId.value) ?? null)
  const purchase = computed(() => item.value?.purchases[0] ?? null)
  const people = computed(() => data.view.value?.people.map((person) => person.id) ?? [])

  watch(open, (now) => {
    if (!now) return
    const current = item.value
    const bought = purchase.value
    title.value = current?.title ?? ''
    amount.value = bought
      ? bought.price_mode === 'per_unit'
        ? (decimalMul(bought.amount, bought.qty) ?? bought.amount)
        : bought.amount
      : ''
    buyer.value = bought?.buyer || ME
    storeId.value = ''
    const split = current?.split
    if (split && 'by_units' in split) {
      mode.value = 'units'
      units.value = { ...split.by_units.units }
      picked.value = Object.keys(split.by_units.units)
    } else {
      const among = split?.equal.among ?? []
      mode.value = among.length && among.length < people.value.length ? 'some' : 'equal'
      picked.value = among.length ? [...among] : [...people.value]
      units.value = {}
    }
  })

  /** Who carries the purchase and by what weight, in the order of the event's people. */
  const weights = computed(() =>
    people.value.map((person) => {
      if (mode.value === 'equal') return 1
      if (mode.value === 'some') return picked.value.includes(person) ? 1 : 0
      return Math.max(Number(units.value[person] ?? 0) || 0, 0)
    }),
  )
  const step = computed(() => Number(data.event.value?.rounding_step ?? 1) || 1)
  const preview = computed(() => splitPreview(Number(amount.value) || 0, weights.value, step.value))

  const form = useFormValidation(
    () => ({
      amount: positiveAmount(amount.value),
      title: required(title.value),
      store: buyer.value === ME ? required(storeId.value, 'pickStore') : null,
      split: weights.value.some((weight) => weight > 0) ? null : t('eventScreen.purchase.nobody'),
    }),
    { resetOn: open },
  )

  /** The split the backend stores: everyone (`among: []`), the picked people, or their units. */
  function toSplit(): ItemSplit {
    if (mode.value === 'units') {
      return {
        by_units: {
          units: Object.fromEntries(
            people.value
              .filter((_, index) => (weights.value[index] ?? 0) > 0)
              .map((id) => [id, units.value[id] ?? '0']),
          ),
        },
      }
    }
    return { equal: { among: mode.value === 'some' ? people.value.filter((id) => picked.value.includes(id)) : [] } }
  }

  function toDraft(): SharedPurchaseDraft {
    return {
      item_id: item.value?.id ?? null,
      new_item_title: item.value ? null : title.value.trim(),
      new_item_unit: null,
      buyer: buyer.value,
      qty: '1',
      amount: amount.value.trim(),
      currency: '',
      price_mode: 'total',
      rate_to_event: null,
      at: purchase.value?.at ?? null,
      store_id: buyer.value === ME ? storeId.value || null : null,
    }
  }

  function toggle(person: string, on: boolean) {
    picked.value = on ? [...new Set([...picked.value, person])] : picked.value.filter((id) => id !== person)
  }

  return {
    amount,
    title,
    buyer,
    storeId,
    mode,
    picked,
    units,
    item,
    purchase,
    people,
    preview,
    form,
    toSplit,
    toDraft,
    toggle,
  }
}

export type PurchaseForm = ReturnType<typeof usePurchaseForm>
