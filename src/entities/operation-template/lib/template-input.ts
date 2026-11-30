/** What a stored template is as input again (an undo of a delete, an edit that keeps the rest). */
export function templateInputOf(template: OperationTemplate): OperationTemplateInput {
  const { id: _id, archived: _archived, created_at: _created, ...input } = template
  return input
}

/** The quick-add kind a template writes: an income or an expense. */
export const templateQuickKind = (template: Pick<OperationTemplate, 'kind'>) =>
  template.kind === 'income' ? ('topup' as const) : ('payment' as const)

/** The templates the quick add offers for its kind, live only, by name. */
export function templatesOfKind(
  templates: readonly OperationTemplate[] | undefined,
  kind: string,
): OperationTemplate[] {
  return (templates ?? [])
    .filter((template) => !template.archived && templateQuickKind(template) === kind)
    .sort((left, right) => left.name.localeCompare(right.name))
}
