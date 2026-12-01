/** How a document reads in a list (v3.6, boards «Документы: счёт, акт, договор»): its status and total. */

export type DocumentStatus = 'draft' | 'issued' | 'overdue' | 'partly_paid' | 'paid' | 'cancelled'
export type DocumentFilter = 'all' | 'invoice' | 'act' | 'contract' | 'overdue'

export const DOCUMENT_FILTERS: DocumentFilter[] = ['all', 'invoice', 'act', 'contract', 'overdue']

/** The sum of the lines with their VAT. */
export function documentTotal(doc: BusinessDocument): number {
  return doc.lines.reduce((sum, line) => {
    const net = Number(line.quantity) * Number(line.price)
    return sum + net + (line.vat ? (net * Number(line.vat)) / 100 : 0)
  }, 0)
}

/** «Просрочен» is read from the term on `today` (`YYYY-MM-DD`), never stored. */
export function documentStatus(doc: BusinessDocument, today: string): DocumentStatus {
  if ((doc.state === 'issued' || doc.state === 'partly_paid') && doc.due_at && doc.due_at < today) return 'overdue'
  return doc.state
}

/** A paid invoice without a live act offers «Сформировать акт». */
export function needsAct(doc: BusinessDocument, all: BusinessDocument[]): boolean {
  return (
    doc.kind === 'invoice' &&
    doc.state === 'paid' &&
    !all.some((other) => other.kind === 'act' && other.invoice_id === doc.id && other.state !== 'cancelled')
  )
}

export function filterDocuments(all: BusinessDocument[], filter: DocumentFilter, today: string): BusinessDocument[] {
  if (filter === 'all') return all
  if (filter === 'overdue') return all.filter((doc) => documentStatus(doc, today) === 'overdue')
  return all.filter((doc) => doc.kind === filter)
}
