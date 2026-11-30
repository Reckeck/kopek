/** Editing a template's blocks (T146/T147): order, hiding, text with `{issuer.tax_id}` fields, undo / redo. */

/** Every pack keeps these; the core refuses a version that hides one (`checked_blocks`), the rest depend on the pack. */
export const ALWAYS_LOCKED: readonly BlockKind[] = ['header', 'parties']

/** The blocks whose words the user writes; the others are drawn from the document. */
export const TEXT_BLOCKS: readonly BlockKind[] = ['terms', 'footer', 'reverse_charge']

/** The field picker: what a `{…}` in a block's text prints. */
export const TEMPLATE_FIELDS = [
  'issuer.name',
  'issuer.tax_id',
  'issuer.address',
  'issuer.bank',
  'client.name',
  'client.tax_id',
  'client.address',
  'document.number',
  'document.date',
  'document.due',
  'document.total',
] as const

export type TemplateField = (typeof TEMPLATE_FIELDS)[number]

/** «Образец клиента» for the live preview: no real counterparty leaves the vault into a sample. */
export const SAMPLE_VALUES: Record<TemplateField, string> = {
  'issuer.name': 'ИП Орлов М. А.',
  'issuer.tax_id': '772012345678',
  'issuer.address': 'Москва, ул. Примерная, 1',
  'issuer.bank': 'АО «Банк», БИК 044525000',
  'client.name': 'ООО «Образец»',
  'client.tax_id': '7701234567',
  'client.address': 'Москва, пр. Тестовый, 5',
  'document.number': '2026-001',
  'document.date': '2026-12-01',
  'document.due': '2026-12-15',
  'document.total': '15 000,00 ₽',
}

export const fieldToken = (field: TemplateField) => `{${field}}`

/** The text with every known `{field}` filled from the sample; an unknown one stays as typed. */
export function fillSample(text: string): string {
  return text.replace(/\{([a-z_.]+)\}/g, (whole, name: string) =>
    name in SAMPLE_VALUES ? SAMPLE_VALUES[name as TemplateField] : whole,
  )
}

/** The `{…}` names in a text that the picker does not know: «Проверить» lists them. */
export function unknownFields(text: string): string[] {
  return [...text.matchAll(/\{([a-z_.]+)\}/g)]
    .map((match) => match[1] ?? '')
    .filter((name) => !(TEMPLATE_FIELDS as readonly string[]).includes(name))
}

/** One block a place up (`-1`) or down (`1`); outside the list nothing moves. */
export function moveBlock(blocks: TemplateBlock[], index: number, step: -1 | 1): TemplateBlock[] {
  const target = index + step
  if (target < 0 || target >= blocks.length) return blocks
  const next = [...blocks]
  const [moved] = next.splice(index, 1)
  if (moved) next.splice(target, 0, moved)
  return next
}

export const patchBlock = (blocks: TemplateBlock[], kind: BlockKind, patch: Partial<TemplateBlock>) =>
  blocks.map((block) => (block.kind === kind ? { ...block, ...patch } : block))

/** What «Проверить» finds before the core does: a locked block hidden, a field the picker does not know. */
export function templateProblems(blocks: TemplateBlock[]): { kind: BlockKind; key: string; fields?: string[] }[] {
  const problems: { kind: BlockKind; key: string; fields?: string[] }[] = []
  for (const block of blocks) {
    if (block.hidden && ALWAYS_LOCKED.includes(block.kind))
      problems.push({ kind: block.kind, key: 'docTemplates.lockedHidden' })
    const unknown = unknownFields(block.text)
    if (unknown.length) problems.push({ kind: block.kind, key: 'docTemplates.unknownField', fields: unknown })
  }
  return problems
}

/** Undo / redo over whole block lists: a change drops what was undone after it. */
export interface BlockHistory {
  past: TemplateBlock[][]
  present: TemplateBlock[]
  future: TemplateBlock[][]
}

export const startHistory = (blocks: TemplateBlock[]): BlockHistory => ({ past: [], present: blocks, future: [] })

export function pushHistory(history: BlockHistory, blocks: TemplateBlock[]): BlockHistory {
  if (JSON.stringify(blocks) === JSON.stringify(history.present)) return history
  return { past: [...history.past, history.present], present: blocks, future: [] }
}

export function undoHistory(history: BlockHistory): BlockHistory {
  const previous = history.past.at(-1)
  if (!previous) return history
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] }
}

export function redoHistory(history: BlockHistory): BlockHistory {
  const [next, ...rest] = history.future
  if (!next) return history
  return { past: [...history.past, history.present], present: next, future: rest }
}
