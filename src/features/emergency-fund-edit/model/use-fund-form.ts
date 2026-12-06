import { computed, ref, watch, type Ref } from 'vue'

import { decimalCmp, decimalSub } from '@/shared/lib/decimal'
import { dateInputToIso, localDate } from '@/shared/lib/planning'
import { firstError, integerInRange, required, useFormValidation } from '@/shared/lib/form'

import { call } from '@/shared/api/ipc'

import { useFundGoal, useFundRefresh, useFundSet } from './use-fund-edit'

export const FUND_MONTHS_MAX = 24

/**
 * The fund dialog's fields, filled from the current fund each time it opens.
 * With the checkup's `status` it also sizes the fund in money and can open a goal for it.
 */
export function useFundForm(
  fund: () => EmergencyFund,
  status: () => EmergencyStatus | null | undefined,
  open: Ref<boolean>,
) {
  const storeIds = ref<string[]>([])
  const targetMonths = ref('6')
  const avgMonths = ref('6')
  const makeGoal = ref(false)
  /** The goal that is the fund (`EmergencyFund.goal_id`); empty — none. */
  const goalId = ref('')
  watch(open, (isOpen) => {
    if (!isOpen) return
    storeIds.value = [...fund().scope.store_ids]
    targetMonths.value = String(fund().target_months)
    avgMonths.value = String(fund().avg_months)
    makeGoal.value = false
    goalId.value = fund().goal_id ?? ''
  })

  /** The sum the months stand for at today's spending, and what the accounts still lack. */
  const goal = computed(() => {
    const current = status()
    const months = Number(targetMonths.value)
    if (!current?.e_mand || !months) return null
    const amount = Math.round(Number(current.e_mand) * months)
    return {
      amount: String(amount),
      gap: decimalCmp(String(amount), current.total) === 1 ? (decimalSub(String(amount), current.total) ?? '0') : '0',
      currency: current.currency,
    }
  })

  const months = (value: string) => firstError(required(value), integerInRange(value, 1, FUND_MONTHS_MAX))
  const form = useFormValidation(
    () => ({
      target: months(targetMonths.value),
      avg: months(avgMonths.value),
      accounts: required(storeIds.value, 'pick'),
    }),
    { resetOn: open },
  )
  const refresh = useFundRefresh()
  const set = useFundSet()
  const goalCreate = useFundGoal()

  function createGoal(name: string, saved: EmergencyFund) {
    const sized = goal.value
    if (!makeGoal.value || !sized) return
    // The new goal is the fund's own: linked, so «Копилки» keeps one pot.
    const link = (created: Goal) =>
      void call('emergency_fund_set', { fund: { ...saved, goal_id: created.id } }).then(refresh)
    goalCreate.mutate(
      {
        name,
        active: true,
        target_amount: sized.amount,
        currency: sized.currency,
        starts_at: dateInputToIso(localDate(new Date())),
        deadline: null,
        priority: 3,
        monthly_commitment: null,
        scope: { store_ids: storeIds.value, include_children: false },
        scenario_id: null,
        expected_return: null,
        parts: [],
      },
      { onSuccess: link },
    )
  }

  function save(goalName: string) {
    const next: EmergencyFund = {
      scope: { store_ids: storeIds.value, include_children: false },
      target_months: Number(targetMonths.value),
      avg_months: Number(avgMonths.value),
      goal_id: goalId.value || null,
    }
    set.mutate(
      { fund: next, previous: fund() },
      {
        onSuccess: () => {
          createGoal(goalName, next)
          open.value = false
        },
      },
    )
  }

  return { storeIds, targetMonths, avgMonths, makeGoal, goalId, goal, form, set, save }
}
