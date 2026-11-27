/** The event screen's tabs (boards 850508, 851216, 850637) and what `?tab=` / `?view=` of its address mean. */
export const EVENT_TABS = ['purchases', 'balances', 'plan'] as const

export type EventTab = (typeof EVENT_TABS)[number]

/** The tab of an address; an unknown or missing one is «Покупки». */
export const tabOf = (value: unknown): EventTab =>
  (EVENT_TABS as readonly unknown[]).includes(value) ? (value as EventTab) : 'purchases'
