/**
 * Where an event stands for the reader: the core status says where the money is, the dates say whether the event is
 * still on. An event that ended with debts still open is not «идёт» any more but «не рассчитались», and waits for
 * the settling; a settled or archived one is past.
 */
export type EventPhase = SharedEventStatus | 'unsettled'
export type EventGroup = 'running' | 'unsettled' | 'past'

type Dated = Pick<SharedEventSummary, 'status' | 'starts_on' | 'ends_on'>

const OPEN_DEBTS: ReadonlySet<SharedEventStatus> = new Set(['in_progress', 'settling'])

/** The last day of the event: its end, else its start; `null` for an event without dates. */
const lastDay = (event: Pick<Dated, 'starts_on' | 'ends_on'>) => event.ends_on ?? event.starts_on ?? null

export function eventPhase(event: Dated, today: string): EventPhase {
  const end = lastDay(event)
  return OPEN_DEBTS.has(event.status) && end !== null && end < today ? 'unsettled' : event.status
}

export function eventGroup(event: Dated & Pick<SharedEventSummary, 'archived'>, today: string): EventGroup {
  if (event.status === 'closed' || event.archived) return 'past'
  return eventPhase(event, today) === 'unsettled' ? 'unsettled' : 'running'
}
