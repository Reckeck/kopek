import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { type MaybeRefOrGetter, toValue } from 'vue'

import { call } from '@/shared/api/ipc'

/** The key the `vault-synced` map refreshes for the collection `documents` (ADR 08). */
export const DOCUMENTS_KEY = ['documents'] as const

/** Every document, newest first (`list_documents`). */
export const useDocuments = () =>
  useQuery({
    queryKey: DOCUMENTS_KEY,
    queryFn: () => call<BusinessDocument[]>('list_documents'),
    placeholderData: keepPreviousData,
  })

/** The seven shipped country packs (`list_document_packs`); they change only with the app. */
export const useDocumentPacks = () =>
  useQuery({
    queryKey: ['document-packs'],
    queryFn: () => call<DocumentPack[]>('list_document_packs'),
    staleTime: Number.POSITIVE_INFINITY,
  })

/** What is printed for a document in a pack (`get_document_sheet`). */
export const useDocumentSheet = (id: MaybeRefOrGetter<string>, pack: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: ['document-sheet', id, pack],
    queryFn: () =>
      call<DocumentSheet>('get_document_sheet', { id: toValue(id), pack: toValue(pack), facsimile: false }),
    enabled: () => Boolean(toValue(id) && toValue(pack)),
    placeholderData: keepPreviousData,
  })

/** «Проверить» against a pack (`check_document`). */
export const useDocumentCheck = (id: MaybeRefOrGetter<string>, pack: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: ['document-check', id, pack],
    queryFn: () => call<DocumentCheck>('check_document', { id: toValue(id), pack: toValue(pack) }),
    enabled: () => Boolean(toValue(id) && toValue(pack)),
    placeholderData: keepPreviousData,
  })

export const TEMPLATES_KEY = ['document-templates'] as const

/** The user's own templates, each with its versions (`list_document_templates`). */
export const useDocumentTemplates = () =>
  useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: () => call<DocumentTemplate[]>('list_document_templates'),
    placeholderData: keepPreviousData,
  })

export const DOCUMENT_SETTINGS_KEY = ['document-settings'] as const

/** Numbering and signing of documents (`get_document_settings`). */
export const useDocumentSettings = () =>
  useQuery({
    queryKey: DOCUMENT_SETTINGS_KEY,
    queryFn: () => call<DocumentSettings>('get_document_settings'),
    placeholderData: keepPreviousData,
  })
