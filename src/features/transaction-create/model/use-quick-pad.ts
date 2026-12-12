import { type Ref, nextTick, ref, watch } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'

type PadTarget = { press: (key: PadKey) => void } | null
export type PadField = 'amount' | 'got' | 'charged' | 'item'

/**
 * The phone's keypad of Quick add types into the field last touched: the amount, an exchange's got amount, «Списано»
 * or the active price tag. A field that went away hands the keypad back to the amount.
 */
export function useQuickPad(shown: { exchange: Ref<boolean>; charged: Ref<boolean>; items: Ref<boolean> }) {
  const amountField = ref<PadTarget>(null)
  const gotField = ref<PadTarget>(null)
  const chargedField = ref<PadTarget>(null)
  const itemsField = ref<PadTarget>(null)
  const typing = ref<PadField>('amount')
  watch([shown.exchange, shown.charged, shown.items], ([exchange, charged, items]) => {
    const gone =
      (typing.value === 'got' && !exchange) ||
      (typing.value === 'charged' && (exchange || !charged)) ||
      (typing.value === 'item' && (exchange || !items))
    if (gone) typing.value = 'amount'
  })
  const targets = { amount: amountField, got: gotField, charged: chargedField, item: itemsField }
  function press(key: PadKey) {
    targets[typing.value].value?.press(key)
  }
  /** A function ref for the field the keypad types into. */
  const bind = (field: PadField) => (element: unknown) => {
    targets[field].value = element as PadTarget
  }
  /** «Что купили» opened: the keypad and the focus go to the first price. */
  async function openItems() {
    typing.value = 'item'
    await nextTick()
    ;(itemsField.value as { focus?: (index: number) => void } | null)?.focus?.(0)
  }
  return { typing, press, bind, openItems }
}
