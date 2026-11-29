/**
 * What «Всегда так для «…»» makes a rule of (board 373155): a rule matches the comment or the
 * contact's name (`CategorizationRule`), so the contact's name when there is one, else the comment.
 * Nothing to match on — no rule.
 */
export function rulePattern(
  meta: Pick<TxMeta, 'comment' | 'contact_id'>,
  contactName: (id: string) => string,
): string | null {
  const name = meta.contact_id ? contactName(meta.contact_id).trim() : ''
  if (name) return name
  const comment = meta.comment.trim()
  return comment || null
}
