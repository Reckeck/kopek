import { type ComputedRef, computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useDocuments, useDocumentTemplates } from '@/entities/document'
import { call } from '@/shared/api/ipc'
import type { ModuleName } from '@/shared/lib/modules'

/**
 * Whether the vault holds data of a module, for the «есть данные» mark in Settings › «Уровень и модули»: a business
 * account, a document or a template; a utility or a property account. A tax setting or a tax payment alone is not
 * read here (they have no list of their own), so the mark may be missing where only those exist.
 */
export function useModuleData(): Record<ModuleName, ComputedRef<boolean>> {
  const stores = useQuery({
    queryKey: ['stores'],
    queryFn: () => call<Store[]>('list_stores'),
    placeholderData: keepPreviousData,
  })
  const utilities = useQuery({
    queryKey: ['utilities'],
    queryFn: () => call<UtilityItem[]>('list_utility_items'),
    placeholderData: keepPreviousData,
  })
  const documents = useDocuments()
  const templates = useDocumentTemplates()
  return {
    business: computed(
      () =>
        (stores.data.value ?? []).some((store) => store.business) ||
        (documents.data.value?.length ?? 0) > 0 ||
        (templates.data.value?.length ?? 0) > 0,
    ),
    property: computed(
      () =>
        (utilities.data.value?.length ?? 0) > 0 || (stores.data.value ?? []).some((store) => store.kind === 'property'),
    ),
  }
}
