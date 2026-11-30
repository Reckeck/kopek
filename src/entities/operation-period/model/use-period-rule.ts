import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { isPeriodDay } from '../lib/period-form'
import { PERIOD_RULE_PRESETS, type PeriodRulePreset } from '../lib/period-rule'

/** The core's own answer to «what period does this rule give on this money date» (`resolve_period_rule`, pure). */
export const resolvePeriodRule = (rule: PeriodRule, moneyDate: string) =>
  call<OpPeriod>('resolve_period_rule', { rule, moneyDate })

/** The period `rule` gives on `moneyDate` (`YYYY-MM-DD`); idle without a rule or a date. */
export function useResolvedPeriod(rule: MaybeRefOrGetter<PeriodRule | null>, moneyDate: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['period-rule', toValue(rule), toValue(moneyDate)]),
    queryFn: () => resolvePeriodRule(toValue(rule) as PeriodRule, toValue(moneyDate)),
    enabled: computed(() => Boolean(toValue(rule)) && isPeriodDay(toValue(moneyDate))),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export interface RulePresetPeriod {
  rule: PeriodRulePreset
  period: OpPeriod
}

/** The five presets of the picker resolved on `moneyDate`, in their order. */
export function useRulePresets(moneyDate: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: computed(() => ['period-rule', 'presets', toValue(moneyDate)]),
    queryFn: async (): Promise<RulePresetPeriod[]> => {
      const day = toValue(moneyDate)
      const periods = await Promise.all(PERIOD_RULE_PRESETS.map((rule) => resolvePeriodRule(rule, day)))
      return PERIOD_RULE_PRESETS.map((rule, index) => ({ rule, period: periods[index] }))
    },
    enabled: computed(() => toValue(enabled) && isPeriodDay(toValue(moneyDate))),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export interface SpreadAsk {
  amount: string
  asset: AssetIdent
  period: OpPeriod
  mode: SpreadMode
  shares?: MonthShare[]
}

/** The month shares the core gives a spread (`preview_spread`); the UI never computes shares itself (B6). */
export function useSpreadPreview(ask: MaybeRefOrGetter<SpreadAsk | null>) {
  return useQuery({
    queryKey: computed(() => ['period-spread', toValue(ask)]),
    queryFn: () => {
      const { amount, asset, period, mode, shares } = toValue(ask) as SpreadAsk
      return call<MonthShare[]>('preview_spread', { amount, asset, period, mode, shares: shares ?? null })
    },
    enabled: computed(() => toValue(ask) !== null),
    placeholderData: keepPreviousData,
    retry: false,
  })
}
