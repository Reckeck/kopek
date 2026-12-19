import { money } from './flows'
import type { AnalyticsMockContext } from './flows'

export const blank = (key: string, name: string, source: FlowSource): FlowRow => ({
  key,
  name,
  source,
  planned: null,
  actual: '0',
  native: null,
  day: null,
  status: 'unplanned',
  occurrence: null,
  limit: null,
  months: [],
  usual: null,
  usual_to_date: null,
  forecast: null,
  tx_ids: [],
})

export interface MockBillDue {
  propertyId: string
  title: string
  amount: number
  currency: string
  payDay: number | null
}

export function billRows(
  month: string,
  ctx: AnalyticsMockContext,
  bills: MockBillDue[],
  days: number,
  elapsed: number,
): FlowRow[] {
  return bills
    .filter((bill) => bill.amount > 0)
    .map((bill) => {
      const day = Math.min(bill.payDay ?? days, days)
      return {
        ...blank(`utility:${bill.propertyId}:${month}`, bill.title, 'utility'),
        planned: money(bill.amount * ctx.priceOf(bill.currency) * (ctx.scale ?? 1)),
        day,
        status: (day < elapsed ? 'overdue' : 'ahead') as FlowStatus,
      }
    })
}
