import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import type { MaybeRefOrGetter } from 'vue'
import { computed, toValue } from 'vue'

import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'

const emptyContact = (name: string): ContactDraft => ({
  name,
  kind: 'company',
  note: '',
  accounts: [],
  group: '',
})

/** The company contact of a rent: made from a name, linked to the item, and the past payments pointed at it. */
export function useRentCompany(item: MaybeRefOrGetter<UtilityItem | null | undefined>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [['utilities'], ['contacts'], ['transactions'], ['rent-unlinked'], ...PLANNING_KEYS])
      void queryClient.invalidateQueries({ queryKey })
  }

  /** A new company contact; the caller links it (the sheet's form, or `link` on the saved item). */
  const create = useMutation({
    mutationFn: (name: string) => call<Contact>('create_contact', { input: emptyContact(name) }),
    onSuccess: refresh,
    meta: {
      success: (data) => t('rentContract.companyCreated', { name: (data as Contact).name }),
      error: 'rentContract.companyFailed',
    },
  })

  /** Links `contactId` to the saved item at once (the card's one tap); the sheet links through its own save. */
  const link = useMutation({
    mutationFn: (contactId: string | null) => {
      const current = toValue(item)
      if (!current || !('housing' in current.kind)) throw new Error('not a rent item')
      const { id: _id, rates: _rates, ...base } = current
      const input: UtilityInput = { ...base, kind: { housing: { ...current.kind.housing, contact_id: contactId } } }
      return call<UtilityItem>('update_utility_item', { input: { id: current.id, item: input, base } })
    },
    onSuccess: refresh,
    meta: { success: 'rentContract.companyLinked', error: 'rentContract.companyFailed' },
  })

  const unlinked = useQuery({
    // no placeholder: another rent's count
    queryKey: computed(() => ['rent-unlinked', toValue(item)?.id, companyOf(toValue(item))]),
    queryFn: () => call<number>('get_rent_unlinked_payments', { id: toValue(item)?.id }),
    enabled: computed(() => Boolean(companyOf(toValue(item)))),
  })

  const relink = useMutation({
    mutationFn: () => call<number>('relink_rent_payments', { id: toValue(item)?.id }),
    onSuccess: refresh,
    meta: {
      success: (count) => t('rentContract.relinked', { count: count as number }),
      error: 'rentContract.companyFailed',
    },
  })

  return { create, link, unlinked, relink }
}

export const companyOf = (item: UtilityItem | null | undefined): string | null =>
  item && 'housing' in item.kind ? item.kind.housing.contact_id : null
