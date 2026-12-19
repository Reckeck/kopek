import type { MockBillDue } from './analytics/flow-rows'
import { mockMonthFlow } from './analytics/month-flow'
import { categoryLimits } from './commands-budget-actions'
import { analyticsContext } from './market'
import type { MockBasis } from './period'
import { planningContext } from './planning-context'
import { mockPutAside } from './planning/plan-preview'
import { mockPotPlan } from './planning/savings'
import { upcoming } from './planning/upcoming'
import { planUtilities } from './planning/utilities'
import { mockSettings } from './vault-data'

function billsDue(month: string): MockBillDue[] {
  const ctx = planningContext()
  return ctx.stores.flatMap((store) => {
    if (store.archived || !store.property) return []
    const bill = planUtilities(
      'get_utility_bill',
      { propertyId: store.id, period: month },
      ctx,
      mockSettings,
    ) as UtilityBill
    const byCurrency = new Map<string, number>()
    for (const line of bill.lines) {
      const housing = 'housing' in line.item.kind ? line.item.kind.housing : null
      if (housing?.automation_id && automationPlanned(month, housing.automation_id)) continue
      const left = Number(line.amount ?? line.estimate ?? 0) - Number(line.paid)
      if (left <= 0) continue
      const code = line.item.currency.toUpperCase()
      byCurrency.set(code, (byCurrency.get(code) ?? 0) + left)
    }
    return [...byCurrency].map(([currency, amount]) => ({
      propertyId: store.id,
      title: store.name,
      amount,
      currency,
      payDay: bill.pay_day,
    }))
  })
}

function automationPlanned(month: string, automationId: string): boolean {
  return upcoming(62).some((item) => item.source_id === automationId && item.date.startsWith(month))
}

export function mockMonthFlowOf(month: string, basis: MockBasis = 'period'): MonthFlow {
  const plan = {
    putAside: mockPutAside(planningContext(), mockSettings),
    pots: (pool: number) => mockPotPlan(mockSettings, pool),
  }
  return mockMonthFlow(month, basis, analyticsContext(), categoryLimits(), plan, billsDue(month))
}

export function mockMonthAllowance(month: string): { income: number; fixed: number; savings: number } {
  const groups = mockMonthFlowOf(month).groups
  const planned = (kind: FlowGroupKind) => Number(groups.find((group) => group.kind === kind)?.planned ?? 0)
  return { income: planned('income'), fixed: planned('fixed'), savings: planned('put_aside') }
}
