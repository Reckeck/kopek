/** Documents in the mock (T143): `crates/usecases/src/usecases/documents/*`. Board data: invoice 2026-014 to ООО
 * «Ромашка» paid, INV-2026-0015 to Müller Design GmbH of 27 November, 900 + 300 €, due 11 December. */

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockTransactions } from '../demo'
import { mockContacts } from '../ledger'
import { fail, uuid } from '../planning/state'
import { mockDocumentSettings, mockPackBlocks, mockPacks } from './packs'

const line = (title: string, price: string): DocumentLine => ({ title, quantity: '1', unit: '', price })
const party = (name: string, taxId: string, country: string): PartySnapshot => ({
  name,
  requisites: { country, tax_id: taxId } as PartySnapshot['requisites'],
})

function seeded(
  id: string,
  contact: string,
  number: string,
  series: string,
  date: string,
  rest: Partial<BusinessDocument>,
): BusinessDocument {
  return {
    id,
    kind: 'invoice',
    state: 'issued',
    contact_id: contact,
    date,
    currency: 'rub',
    language: '',
    lines: [],
    template: { id: `${series}/invoice`, version: 1 },
    payment_tx_ids: [],
    note: '',
    created_at: `${date}T09:00:00Z`,
    issue: {
      number,
      seq: Number(number.split('-').at(-1)),
      year: 2026,
      series,
      template: { id: `${series}/invoice`, version: 1 },
      issuer: party('ИП Орлов М. А.', '770100000001', 'RU'),
      client: party(contact === 'mock-contact-muller' ? 'Müller Design GmbH' : 'ООО «Ромашка»', '', ''),
      issued_at: `${date}T09:00:00Z`,
    },
    ...rest,
  }
}

export const mockDocuments: BusinessDocument[] = [
  seeded('mock-doc-014', 'mock-contact-romashka', '2026-014', 'ru', '2026-11-14', {
    state: 'paid',
    due_at: '2026-11-28',
    lines: [line('Разработка сайта', '85000')],
  }),
  seeded('mock-doc-0015', 'mock-contact-muller', 'INV-2026-0015', 'eu', '2026-11-27', {
    currency: 'eur',
    language: 'en+ru',
    due_at: '2026-12-11',
    lines: [line('Design', '900'), line('Support', '300')],
  }),
]

const total = (doc: BusinessDocument) =>
  doc.lines.reduce((sum, entry) => sum + Number(entry.quantity) * Number(entry.price), 0)
const find = (id: string) => mockDocuments.find((doc) => doc.id === id) ?? fail(`document ${id}`, 'NOT_FOUND')
const draft = (id: string) => {
  const doc = find(id)
  return doc.state === 'draft' ? doc : fail('only a draft is edited or deleted')
}

function applied(doc: BusinessDocument, input: DocumentDraftInput): BusinessDocument {
  if (!input.contact_id) fail('choose a client')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) fail('the date is YYYY-MM-DD')
  if (input.due_at && input.due_at < input.date) fail('the term is a date on or after the document’s')
  return { ...doc, ...input, currency: input.currency.trim().toLowerCase() }
}

function replace(doc: BusinessDocument): BusinessDocument {
  const index = mockDocuments.findIndex((entry) => entry.id === doc.id)
  if (index >= 0) mockDocuments[index] = doc
  else mockDocuments.push(doc)
  return doc
}

function maskOf(series: string, kind: DocumentKind): string {
  const own = mockDocumentSettings.series.find((entry) => entry.id === series)
  const eu = series === 'eu' || series === 'int'
  if (own) return kind === 'invoice' ? own.invoice_mask : kind === 'act' ? own.act_mask : own.contract_mask
  return eu ? `${kind === 'act' ? 'ACT' : 'INV'}-{YYYY}-{NNNN}` : '{YYYY}-{NNN}'
}

const formatted = (mask: string, year: number, seq: number) =>
  mask
    .replace('{YYYY}', String(year))
    .replace(/\{(N+)\}/, (_all, digits: string) => String(seq).padStart(digits.length, '0'))

function paidState(doc: BusinessDocument, txIds: string[]): DocumentState {
  const paid = txIds.reduce((sum, txId) => {
    const tx = mockTransactions.find((entry) => 'topup' in entry && entry.topup.meta.id === txId)
    return sum + (tx && 'topup' in tx ? Number(tx.topup.amount) : 0)
  }, 0)
  if (!txIds.length) return 'issued'
  return paid >= total(doc) ? 'paid' : 'partly_paid'
}

export const documentCommands: MockCommands = {
  list_documents: () => resolve([...mockDocuments].sort((left, right) => right.date.localeCompare(left.date))),
  create_document: ({ args }) => {
    const base = {
      id: uuid(),
      state: 'draft',
      payment_tx_ids: [],
      created_at: new Date().toISOString(),
    } as unknown as BusinessDocument
    return resolve(replace(applied(base, args?.input as DocumentDraftInput)))
  },
  update_document: ({ args }) => resolve(replace(applied(draft(String(args?.id)), args?.input as DocumentDraftInput))),
  delete_document: ({ args }) => {
    const doc = draft(String(args?.id))
    mockDocuments.splice(mockDocuments.indexOf(doc), 1)
    return resolve(doc)
  },
  restore_document: ({ args }) => resolve(replace(args?.document as BusinessDocument)),
  issue_document: ({ args }) => {
    const doc = draft(String(args?.id))
    if (!doc.lines.length) fail('a document has at least one line')
    const series = String(args?.series).toLowerCase()
    const year = Number(doc.date.slice(0, 4))
    const seq =
      Math.max(
        0,
        ...mockDocuments
          .filter((entry) => entry.kind === doc.kind && entry.issue?.year === year)
          .map((entry) => entry.issue?.seq ?? 0),
      ) + 1
    const template = { ...doc.template, version: Math.max(1, doc.template.version) }
    return resolve(
      replace({
        ...doc,
        state: 'issued',
        issue: {
          number: formatted(maskOf(series, doc.kind), year, seq),
          seq,
          year,
          series,
          template,
          issuer: party('ИП Орлов М. А.', '770100000001', 'RU'),
          client: party(mockContacts.find((contact) => contact.id === doc.contact_id)?.name ?? '', '', ''),
          issued_at: new Date().toISOString(),
        },
      }),
    )
  },
  link_document_payment: ({ args }) => {
    const doc = find(String(args?.id))
    const txIds = [...new Set([...doc.payment_tx_ids, String(args?.txId)])]
    return resolve(replace({ ...doc, payment_tx_ids: txIds, state: paidState(doc, txIds) }))
  },
  unlink_document_payment: ({ args }) => {
    const doc = find(String(args?.id))
    const txIds = doc.payment_tx_ids.filter((txId) => txId !== args?.txId)
    return resolve(replace({ ...doc, payment_tx_ids: txIds, state: paidState(doc, txIds) }))
  },
  cancel_document: ({ args }) => {
    const doc = find(String(args?.id))
    if (doc.state !== 'issued' && doc.state !== 'partly_paid')
      fail('only an issued document that is not paid in full is cancelled')
    return resolve(replace({ ...doc, state: 'cancelled' }))
  },
  act_from_invoice: ({ args }) => {
    const invoice = find(String(args?.id))
    if (invoice.kind !== 'invoice' || invoice.state !== 'paid') fail('an act is made from a paid invoice')
    if (mockDocuments.some((doc) => doc.kind === 'act' && doc.invoice_id === invoice.id && doc.state !== 'cancelled'))
      fail('the invoice already has an act')
    const { issue: _issue, expected_id: _expected, ...rest } = invoice
    return resolve(
      replace({
        ...rest,
        id: uuid(),
        kind: 'act',
        state: 'draft',
        date: new Date().toISOString().slice(0, 10),
        due_at: undefined,
        invoice_id: invoice.id,
        template: { id: '', version: 0 },
        payment_tx_ids: [],
        created_at: new Date().toISOString(),
      }),
    )
  },
  plan_invoice_income: ({ args }) => resolve(replace({ ...find(String(args?.id)), expected_id: uuid() })),
  check_document: ({ args }) => {
    const doc = find(String(args?.id))
    return resolve({
      missing: [],
      no_lines: !doc.lines.length,
      no_term: doc.kind === 'invoice' && !doc.due_at,
    } satisfies DocumentCheck)
  },
  save_document_pdf: ({ args }) => resolve(`~/Documents/${find(String(args?.id)).issue?.number ?? 'draft'}.pdf`),
  get_document_sheet: ({ args }) => {
    const doc = find(String(args?.id))
    const packId = doc.issue?.series ?? String(args?.pack)
    const found = mockPacks.find((entry) => entry.id === packId) ?? fail(`no pack ${packId}`)
    const blocks = mockPackBlocks(packId, doc.kind).filter((block) => !block.hidden)
    const sum = total(doc)
    const signed = blocks.some((block) => block.kind === 'signatures')
    return resolve({
      blocks,
      net: String(sum),
      vat: '0',
      total: String(sum),
      words: (doc.language ? doc.language.split('+') : found.languages).map(
        () => `${sum} ${doc.currency.toUpperCase()}`,
      ),
      issuer_stamp: signed && found.stamp && mockDocumentSettings.signing.stamp,
      client_stamp: false,
      signers: signed ? [{ title: 'ИП', basis: '', short_name: 'Орлов М. А.' }] : [],
      facsimile: false,
    } satisfies DocumentSheet)
  },
}
