/** `What's new` of the printable report of the operations list («Экспорт» › «Отчёт для печати»): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_REPORT_PDF: WhatsNewEntry[] = [
  {
    // Owner 07.12: «нельзя экспортировать в pdf» — the option was shown but had no writer.
    id: 'reportPdf',
    date: '2026-12-07',
    points: [{ key: 'pdf', route: 'money-operations' }],
  },
]
