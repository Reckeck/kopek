import { automationOf } from './flow-view'

/** What a row of «Обязательные» opens: its payment's editor (D11), the bills page (D12), or its detail panel. */
export type MandatoryTap = { kind: 'payment'; id: string } | { kind: 'bills' } | { kind: 'detail' }

/** The page of the utilities and the reminders («Счета и напоминания», D12): the one place that names it. */
export const BILLS_TO = { name: 'money-upcoming', query: { view: 'utilities' } } as const

export function mandatoryTap(row: Pick<FlowRow, 'key' | 'source'>): MandatoryTap {
  const id = automationOf(row.key)
  if (id) return { kind: 'payment', id }
  return row.source === 'utility' ? { kind: 'bills' } : { kind: 'detail' }
}
