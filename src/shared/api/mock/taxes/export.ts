/** Tax exports in the mock (redesign v3.5, ADR 07): `crates/usecases/src/usecases/taxes/export.rs`, RUB operations only. */

import { localDay } from '@/shared/lib/datetime'
import { txMeta } from '@/shared/lib/transactions'

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockStores, mockTransactions } from '../demo'
import { mockContacts } from '../ledger'

export const mockTaxExports: TaxExport[] = []

function operations(year: number): ExportOperation[] {
  return mockTransactions.flatMap((tx) => {
    const body = 'topup' in tx ? tx.topup : 'payment' in tx ? tx.payment : null
    if (body?.asset.symbol.toUpperCase() !== 'RUB') return []
    const meta = txMeta(tx)
    if (!meta.timestamp.startsWith(String(year)) || meta.categories.includes('opening_balance')) return []
    const account = mockStores.some((store) => store.id === body.store_id && store.business)
    if (!(meta.tax?.business ?? account)) return []
    const income = 'topup' in tx
    const kind = meta.tax?.income_kind
    if (income && kind && kind !== 'activity') return []
    const contact = mockContacts.find((entry) => entry.id === meta.contact_id)
    return [
      {
        id: meta.id,
        date: meta.timestamp.slice(0, 10),
        amount: income ? body.amount : `-${body.amount}`,
        currency: body.asset.symbol,
        original: body.amount,
        category: meta.categories[0] ?? '',
        ...(contact ? { counterparty: contact.name } : {}),
        ...(meta.tax?.document_id ? { document: meta.tax.document_id } : {}),
        comment: meta.comment,
        sorted: !income || Boolean(kind),
        company: contact?.kind === 'company',
      },
    ]
  })
}

/** A short stable digest of the rows (the core uses SHA-256; the mock only needs to notice a change). */
function digest(text: string) {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return (hash >>> 0).toString(16)
}

export function taxExport(kind: TaxExportKind, year: number): TaxExportData {
  const all = operations(year)
  const included = all
    .filter((row) => Number(row.amount) > 0 && row.sorted)
    .sort((left, right) => left.date.localeCompare(right.date))
  const kudir: KudirRow[] =
    kind === 'kudir'
      ? included.map((row, index) => ({
          number: index + 1,
          date: row.date,
          ...(row.document ? { document: row.document } : {}),
          ...(row.counterparty ? { counterparty: row.counterparty } : {}),
          comment: row.comment,
          income: row.amount,
        }))
      : []
  const rows =
    kind === 'npd_register'
      ? included
      : kind === 'accountant'
        ? [...all].sort((left, right) => left.date.localeCompare(right.date))
        : []
  const incomes = all.filter((row) => Number(row.amount) > 0)
  const sum = (list: ExportOperation[]) => String(list.reduce((total, row) => total + Number(row.amount), 0))
  const noDocument = incomes.filter((row) => row.sorted && !row.document)
  const unsorted = incomes.filter((row) => !row.sorted)
  const data: TaxExportData = {
    kind,
    year,
    as_of: localDay(),
    kudir,
    declaration: [],
    operations: rows,
    warnings: {
      no_document: noDocument.length,
      no_document_amount: sum(noDocument),
      unsorted: unsorted.length,
      unsorted_amount: sum(unsorted),
      year_open: new Date().getFullYear() <= year,
    },
    digest: '',
  }
  return { ...data, digest: digest(JSON.stringify([kudir, rows])) }
}

function recordExport(kind: TaxExportKind, year: number): TaxExport {
  const data = taxExport(kind, year)
  const record: TaxExport = {
    id: crypto.randomUUID(),
    kind,
    year,
    created_at: new Date().toISOString(),
    rows: data.kudir.length + data.declaration.length + data.operations.length,
    digest: data.digest,
  }
  mockTaxExports.push(record)
  return record
}

export const taxExportCommands: MockCommands = {
  get_tax_export: ({ args }) =>
    resolve(taxExport(args?.kind as TaxExportKind, Number(args?.year ?? new Date().getFullYear()))),
  record_tax_export: ({ args }) => resolve(recordExport(args?.kind as TaxExportKind, Number(args?.year))),
  // No save dialog in the browser: the file counts as saved under its name, and the export is recorded, as the core does.
  save_tax_file: ({ args }) => {
    const kind = args?.kind as TaxExportKind
    const year = Number(args?.year)
    recordExport(kind, year)
    const extension = args?.format === 'pack' ? 'zip' : String(args?.format)
    return resolve(`${kind}-${year}.${extension}`)
  },
  save_tax_bank_statement: () => resolve(null),
  list_tax_exports: () =>
    resolve(
      [...mockTaxExports]
        .sort((left, right) => right.created_at.localeCompare(left.created_at))
        .map((record) => ({ export: record, changed: taxExport(record.kind, record.year).digest !== record.digest })),
    ),
}
