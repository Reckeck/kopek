import { localDate } from '@/shared/lib/planning'

/** The records grouped by the local day they were shown, in the order given (the stamp is UTC: its date can be the day before). */
export function groupByDay(records: readonly NoticeRecord[]): [string, NoticeRecord[]][] {
  const groups = new Map<string, NoticeRecord[]>()
  for (const record of records) {
    const day = localDate(new Date(record.delivered_at))
    groups.set(day, [...(groups.get(day) ?? []), record])
  }
  return [...groups.entries()]
}
