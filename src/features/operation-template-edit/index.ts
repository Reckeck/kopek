/**
 * Managing operation templates (spec redesign-b B13, BQ11: from the quick add's templates sheet).
 * - `TemplatesDialog`: the list and the editor in one dialog over the caller (quick add, the regular income's editor).
 * - `TemplateList`: live then archived templates, edit, archive, delete with undo, «В архив» after a refused delete.
 * - `TemplateEditor`: name, kind, category, account (`#account`), optional amount, «За что» rule.
 * - `lib/template-draft`: the editor's fields, their rules (rule 13) and the template input.
 */
export * from './ui/template-list'
export * from './ui/template-editor'
export * from './lib/template-draft'
export * from './ui/templates-dialog'
