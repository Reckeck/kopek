import { describe, expect, it } from 'vitest'

import { documentStatus, documentTotal, filterDocuments, needsAct } from './document-line'

const doc = (patch: Partial<BusinessDocument>): BusinessDocument =>
  ({
    id: 'inv',
    kind: 'invoice',
    state: 'issued',
    contact_id: 'c',
    date: '2026-11-27',
    currency: 'eur',
    language: '',
    lines: [
      { title: 'Design', quantity: '1', unit: '', price: '900' },
      { title: 'Support', quantity: '1', unit: '', price: '300', vat: '20' },
    ],
    template: { id: '', version: 0 },
    payment_tx_ids: [],
    note: '',
    created_at: '',
    ...patch,
  }) as BusinessDocument

describe('document-line', () => {
  it('adds the lines and their VAT', () => {
    expect(documentTotal(doc({}))).toBe(1260)
  })

  it('reads overdue from the term, never for a draft or a paid one', () => {
    expect(documentStatus(doc({ due_at: '2026-12-11' }), '2026-12-12')).toBe('overdue')
    expect(documentStatus(doc({ due_at: '2026-12-11' }), '2026-12-11')).toBe('issued')
    expect(documentStatus(doc({ due_at: '2026-12-11', state: 'paid' }), '2026-12-12')).toBe('paid')
    expect(documentStatus(doc({ due_at: '2026-12-11', state: 'draft' }), '2026-12-12')).toBe('draft')
  })

  it('offers an act for a paid invoice without one', () => {
    const paid = doc({ state: 'paid' })
    expect(needsAct(paid, [paid])).toBe(true)
    const act = doc({ id: 'act', kind: 'act', state: 'draft', invoice_id: 'inv' })
    expect(needsAct(paid, [paid, act])).toBe(false)
    expect(needsAct(doc({}), [doc({})])).toBe(false)
  })

  it('filters by kind and by overdue', () => {
    const all = [doc({ due_at: '2026-12-01' }), doc({ id: 'act', kind: 'act' })]
    expect(filterDocuments(all, 'act', '2026-12-05').map((entry) => entry.id)).toEqual(['act'])
    expect(filterDocuments(all, 'overdue', '2026-12-05').map((entry) => entry.id)).toEqual(['inv'])
  })
})
