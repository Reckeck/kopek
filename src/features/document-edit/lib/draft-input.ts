/** The editor's draft of a document and the input the core takes (T145). */

export interface DraftLine {
  title: string
  quantity: string
  price: string
}

export interface DocumentDraft {
  kind: DocumentKind
  contactId: string
  date: string
  dueAt: string
  currency: string
  lines: DraftLine[]
}

export const emptyLine = (): DraftLine => ({ title: '', quantity: '1', price: '' })

export function draftOf(doc: BusinessDocument): DocumentDraft {
  return {
    kind: doc.kind,
    contactId: doc.contact_id,
    date: doc.date,
    dueAt: doc.due_at ?? '',
    currency: doc.currency.toUpperCase(),
    lines: doc.lines.length
      ? doc.lines.map((line) => ({ title: line.title, quantity: line.quantity, price: line.price }))
      : [emptyLine()],
  }
}

/** Blank lines are left out; the rest keep the document's other fields. */
export function inputOf(draft: DocumentDraft, doc?: BusinessDocument): DocumentDraftInput {
  return {
    kind: draft.kind,
    contact_id: draft.contactId,
    date: draft.date,
    ...(draft.dueAt ? { due_at: draft.dueAt } : {}),
    currency: draft.currency.toLowerCase(),
    language: doc?.language ?? '',
    lines: draft.lines
      .filter((line) => line.title.trim() || line.price)
      .map((line) => ({
        title: line.title.trim(),
        quantity: line.quantity || '1',
        unit: '',
        price: line.price || '0',
      })),
    template: doc?.template ?? { id: '', version: 0 },
    ...(doc?.invoice_id ? { invoice_id: doc.invoice_id } : {}),
    ...(doc?.contract_id ? { contract_id: doc.contract_id } : {}),
    note: doc?.note ?? '',
  }
}

/** The first problem of a draft as an i18n key, or null: a line needs a title and a price. */
export function draftError(draft: DocumentDraft): string | null {
  const lines = draft.lines.filter((line) => line.title.trim() || line.price)
  if (draft.kind !== 'contract' && !lines.length) return 'documents.needLine'
  if (lines.some((line) => !line.title.trim())) return 'documents.lineTitle'
  if (lines.some((line) => !(Number(line.quantity) > 0) || !(Number(line.price) >= 0))) return 'documents.lineSum'
  return null
}
