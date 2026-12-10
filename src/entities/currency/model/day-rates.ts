import { onScopeDispose, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { localDate } from '@/shared/lib/planning'

const DEBOUNCE_MS = 400

/** Days already asked, for every screen at once: one request per day and currency pair is enough. */
const asked = new Set<string>()

/** What a screen needs rates for: the currencies and the moment of the operation (RFC 3339 or a local `YYYY-MM-DDTHH:mm`; blank — now). */
export interface DayRatesWant {
  currencies: string[]
  moment: string
}

function dayOf(moment: string): string {
  const parsed = moment ? new Date(moment) : new Date()
  return Number.isNaN(parsed.getTime()) ? '' : localDate(parsed)
}

/**
 * The rates of an operation's own day (card-fx): a payment entered later has the rate of its day only after `ensure_fx` is
 * asked for that date. Asked once per day and currencies, after the caller stops changing them; then the market-rate
 * queries and `refresh` (the roots of what is computed from them: a payment's cost) are read again. `null` asks nothing.
 */
export function useDayRates(want: () => DayRatesWant | null, refresh: string[] = []) {
  const queryClient = useQueryClient()
  let timer: ReturnType<typeof setTimeout> | undefined
  const keyOf = () => {
    const wanted = want()
    const currencies = [...new Set((wanted?.currencies ?? []).map((code) => code.toLowerCase()).filter(Boolean))].sort()
    return wanted && currencies.length ? `${currencies.join(',')}|${dayOf(wanted.moment)}` : ''
  }
  watch(
    keyOf,
    (key) => {
      clearTimeout(timer)
      if (!key || asked.has(key)) return
      timer = setTimeout(() => {
        asked.add(key)
        const [codes, day] = key.split('|')
        const date = !day || day === localDate(new Date()) ? null : day
        void call<EnsureFxOutput>('ensure_fx', {
          input: { currencies: codes.split(','), date } satisfies EnsureFxInput,
        })
          .then((result) => {
            if (!result.points.length) return
            for (const root of ['market-rate', ...refresh]) void queryClient.invalidateQueries({ queryKey: [root] })
          })
          .catch(() => asked.delete(key))
      }, DEBOUNCE_MS)
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
}
