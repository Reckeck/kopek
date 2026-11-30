/**
 * Operation templates (spec redesign-b B13, B14; a vault collection, ADR-04): «Аванс», «Зарплата», «Аренда».
 * - `useOperationTemplates`, `OPERATION_TEMPLATES_KEY`: the list (refreshed by `vault-synced` → `operation_templates`).
 * - `useTemplateMutations`: create / change, archive, delete with undo; `templateRefusal` — the core's words.
 * - `templateInputOf`, `templateQuickKind`, `templatesOfKind`: a template as input, its quick-add kind, the live ones.
 */
export * from './lib/template-input'
export * from './model/use-operation-templates'
