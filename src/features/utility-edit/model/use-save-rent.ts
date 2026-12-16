import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { type PendingAttachment, useAttachPending } from '@/features/attachment-edit/@x/utility-edit'
import { storeUpdateInput } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { utilityInputOf } from '@/shared/lib/utility-input'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { homeChanged, type RentTermsDraft, rentHomePatch } from '../lib/rent-terms'

/**
 * What the rent dialog saves: the rent item as the form has it, the month a changed rent holds from, the draft for the home,
 * the contract pages picked before a new rent was saved. */
export interface RentSave {
  home: Store
  item: UtilityItem | null
  input: UtilityInput
  draft: RentTermsDraft
  pages: PendingAttachment[]
  ratesFrom?: string
}

/** The home with what the rent draft says about it: its company and, in `PropertyInfo`, the address, area and currency. */
export function rentHomeInput(home: Store, draft: RentTermsDraft): UpdateStoreInput {
  const patch = rentHomePatch(home, draft)
  const input = storeUpdateInput(home, { contact_id: patch.contactId })
  if (!home.property) return input
  return {
    ...input,
    property: { ...home.property, address: patch.address, area: patch.area, currency: patch.currency },
  }
}

/**
 * One save of the rent dialog (owner 07.12: one place per fact): the rent item, then the home when its company,
 * address, area or currency changed — the dialog is the only form that edits them for a rented home.
 */
export function useSaveRent(done: () => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const attach = useAttachPending()
  return useMutation({
    mutationFn: async ({ home, item, input, draft, pages, ratesFrom }: RentSave) => {
      const saved = item
        ? await call<UtilityItem>('update_utility_item', {
            input: { id: item.id, item: input, base: utilityInputOf(item), rates_from: ratesFrom },
          })
        : await call<UtilityItem>('create_utility_item', { input })
      if (homeChanged(home, draft)) await call<Store>('update_store', { input: rentHomeInput(home, draft) })
      await attach({ kind: 'utility_item', id: saved.id }, pages)
      return saved
    },
    onSuccess: () => {
      void invalidateVaultData(queryClient)
      for (const queryKey of [
        ['utilities'],
        ['utility-trend'],
        ['utility-bill'],
        ['contacts'],
        ['rent-unlinked'],
        ...PLANNING_KEYS,
      ])
        void queryClient.invalidateQueries({ queryKey })
      done()
    },
    meta: {
      error: 'utilities.saveFailed',
      success: (_data, variables) => ((variables as RentSave).item ? t('utilities.saved') : t('propertyRent.created')),
    },
  })
}
