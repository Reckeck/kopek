import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useContactSummaries, useContacts } from '@/shared/api/queries'
import { useSettingsStore } from '@/shared/store/settings'

import { CONTACT_SHOWS, type ContactShow, contactRows } from '../lib/contacts-list'

/**
 * «Контакты» (boards 848766, 850008): every contact with its debt, narrowed by a chip and the search. Both live in the
 * address (`?show=`, `?q=`), so the list comes back as it was.
 */
export function useContactsList() {
  const route = useRoute()
  const router = useRouter()
  const settings = useSettingsStore()
  const contacts = useContacts()
  const summaries = useContactSummaries()

  const show = computed<ContactShow>({
    get: () =>
      ((CONTACT_SHOWS as readonly string[]).find((value) => value === route.query.show) as ContactShow | undefined) ??
      'all',
    set: (value) => void router.replace({ query: { ...route.query, show: value === 'all' ? undefined : value } }),
  })
  const text = computed<string>({
    get: () => (typeof route.query.q === 'string' ? route.query.q : ''),
    set: (value) => void router.replace({ query: { ...route.query, q: value || undefined } }),
  })
  const rows = computed(() =>
    contactRows(contacts.data.value ?? [], summaries.data.value ?? [], show.value, text.value),
  )
  const pending = computed(() => contacts.isPending.value || summaries.isPending.value)
  const error = computed(() => contacts.error.value ?? summaries.error.value)
  const currency = computed(() => settings.baseCurrency)

  function refetch() {
    void contacts.refetch()
    void summaries.refetch()
  }

  return { show, text, rows, pending, error, currency, refetch }
}

export type ContactsListData = ReturnType<typeof useContactsList>
