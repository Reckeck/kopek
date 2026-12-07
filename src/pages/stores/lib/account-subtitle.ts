/**
 * The line under an account's name in the list: its kind and how many sub-accounts it has. A kind
 * that only repeats the name («Наличные» under «Наличные») is left out — the board's row has no line then.
 */
export function accountSubtitle(name: string, kind: string, subAccounts: string | null): string {
  const ownKind = kind.trim().toLowerCase() === name.trim().toLowerCase() ? '' : kind
  return [ownKind, subAccounts].filter(Boolean).join(' · ')
}

/** The texts `accountKindLine` picks from; the caller translates. */
export interface KindLabels {
  /** The store kind («Банк», «Биржа»). */
  kind: string
  /** The sub-account's template («Вклад», «Futures»); empty without one. */
  subType: string
  /** A property's kind («Жильё», «Машина»). */
  category: string
}

/**
 * What an account is, for the line under its name on «Капитал». A row never repeats its group: a property says its
 * address or its car («Kia Rio · 2019») and only then its kind, never «Имущество» under «Имущество»; a sub-account says
 * its template or nothing, never its parent's kind again.
 */
export function accountKindLine(
  store: Pick<Store, 'kind' | 'property' | 'sub_type'>,
  depth: number,
  labels: KindLabels,
): string {
  if (depth > 0) return labels.subType
  if (store.kind !== 'property' || !store.property) return labels.kind
  const car = store.property.car
  const facts = car ? [car.model, car.year].filter(Boolean).join(' · ') : store.property.address.trim()
  return facts || labels.category
}
