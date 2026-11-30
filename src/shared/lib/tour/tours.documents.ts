import type { TourStep } from './tours.types.ts'

/** v3.6 «Документы» (ADR 08): the list, a document, the own templates and a template's editor. */
export const DOCUMENT_TOURS: Record<string, TourStep[]> = {
  documents: [
    { target: 'documents-filter', key: 'documents.filter', side: 'bottom' },
    { target: 'documents-act', key: 'documents.act', side: 'top' },
    { target: 'documents-new', key: 'documents.new', side: 'top' },
  ],
  'document-templates': [{ target: 'templates-new', key: 'docTemplates.new', side: 'top' }],
  'document-template': [
    { target: 'template-blocks', key: 'docTemplates.blocks', side: 'bottom' },
    { target: 'template-save', key: 'docTemplates.save', side: 'bottom' },
  ],
  document: [
    { target: 'document-issue', key: 'document.issue', side: 'top' },
    { target: 'document-share', key: 'document.share', side: 'top' },
    { target: 'document-scan', key: 'document.scan', side: 'top' },
  ],
}
