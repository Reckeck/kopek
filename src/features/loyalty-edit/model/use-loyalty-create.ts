import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { hasPoints, openingPointsInput } from '../lib/opening-points'

export interface NewProgrammeRequest {
  name: string
  contactId: string
  info: LoyaltyInfo
  /** «Сколько сейчас», in points; empty or zero — none yet. */
  points: string
}

/**
 * «Создать» of «Бонусы и мили» (accounts-rework W6): the programme with its points' name, worth and unit
 * (`create_loyalty_program`), then the points it already holds as its opening balance. A refused opening leaves no
 * programme behind; «Отменить» archives it.
 */
export function useLoyaltyCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, contactId, info, points }: NewProgrammeRequest) => {
      const input: CreateLoyaltyProgramInput = { name: name.trim(), color: '', contact_id: contactId || null, info }
      const store = await call<Store>('create_loyalty_program', { input })
      if (!hasPoints(points)) return store
      try {
        await call<Transaction>('add_transaction', { input: openingPointsInput(store, points) })
      } catch (error) {
        await call<null>('delete_store', { id: store.id }).catch(() => null)
        throw error
      }
      return store
    },
    onSuccess: async (store) => {
      void invalidateVaultData(queryClient)
      await queryClient.refetchQueries({ queryKey: STORE_TREE_QUERY_KEY })
      onCreated(store)
    },
    meta: {
      success: (data) => t('bonuses.createdNamed', { name: (data as Store).name }),
      error: 'bonuses.createFailed',
      undo: async (data) => {
        await call<null>('archive_store', { id: (data as Store).id, archived: true })
        void invalidateVaultData(queryClient)
      },
    },
  })
}
