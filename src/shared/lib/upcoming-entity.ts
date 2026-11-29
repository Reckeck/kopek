/** The card kind behind a planned item: its automation, reminder or loan account; the rest have no card. */
const ENTITY_KIND: Partial<Record<UpcomingKind, EntityKind>> = {
  automation: 'automation',
  reminder: 'reminder',
  loan_payment: 'store',
}

/** The entity a planned item stands for (its right-click menu), or nothing. */
export function upcomingEntity(item: Pick<UpcomingItem, 'kind' | 'source_id'>): EntityRef | null {
  const kind = ENTITY_KIND[item.kind]
  return kind && item.source_id ? { kind, id: item.source_id } : null
}
