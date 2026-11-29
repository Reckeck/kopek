/** The rule ids in the order they run. */
export function orderedIds(rules: readonly CategorizationRule[]): string[] {
  return [...rules].sort((left, right) => left.order - right.order).map((rule) => rule.id)
}

/** The ids with `id` moved one place up (`-1`) or down (`1`); `null` when it is already at that end. */
export function moveRule(ids: readonly string[], id: string, step: -1 | 1): string[] | null {
  const from = ids.indexOf(id)
  const to = from + step
  if (from < 0 || to < 0 || to >= ids.length) return null
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** The ids with `removed` put back as `added` in its old place: the undo of a delete re-creates the rule with a new id. */
export function replaceId(ids: readonly string[], removed: string, added: string): string[] {
  const next = ids.filter((id) => id !== added)
  const at = next.indexOf(removed)
  if (at < 0) return [...next, added]
  next[at] = added
  return next
}
