export interface TransactionsExportButtonProps {
  /** The list's filter: what `operations by filter` writes. */
  filter: TxFilter
  /** How many operations the filter keeps: the sheet says it. */
  count: number
}

/** The files the export sheet offers (board 374518); the Excel book has no writer yet. */
export type ExportFormat = 'operations' | 'categories' | 'xlsx' | 'pdf'
