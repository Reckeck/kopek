import { type Ref, ref, watch } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'

type PadTarget = { press: (key: PadKey) => void } | null
export type PadField = 'amount' | 'got' | 'charged'

/**
 * The phone's keypad of Quick add types into the field last touched: the amount, an exchange's got amount or
 * «Списано». A field that went away hands the keypad back to the amount.
 */
export function useQuickPad(shown: { exchange: Ref<boolean>; charged: Ref<boolean> }) {
  const amountField = ref<PadTarget>(null)
  const gotField = ref<PadTarget>(null)
  const chargedField = ref<PadTarget>(null)
  const typing = ref<PadField>('amount')
  watch([shown.exchange, shown.charged], ([exchange, charged]) => {
    const gone = (typing.value === 'got' && !exchange) || (typing.value === 'charged' && (exchange || !charged))
    if (gone) typing.value = 'amount'
  })
  const targets = { amount: amountField, got: gotField, charged: chargedField }
  function press(key: PadKey) {
    targets[typing.value].value?.press(key)
  }
  /** A function ref for the field the keypad types into. */
  const bind = (field: PadField) => (element: unknown) => {
    targets[field].value = element as PadTarget
  }
  return { typing, press, bind }
}
