import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useContactDuplicates, useContactOverviews } from '@/shared/api/contact-queries'
import { useContactSummaries, useContacts } from '@/shared/api/queries'
import { useSettingsStore } from '@/shared/store/settings'

import {
  type ContactLayout,
  contactSections,
  saveCollapsed,
  saveLayout,
  savedCollapsed,
  savedLayout,
} from '../lib/contact-sections'
import { CONTACT_SHOWS, type ContactShow, contactRows, showCounts } from '../lib/contacts-list'

/**
 * «Контакты» (boards 848766, 850008): every contact with its debt and company columns, narrowed by a chip and the
 * search (both in the address, `?show=`, `?q=`), nested under their groups or listed plainly (remembered on this
 * device, as are the collapsed groups).
 */
export function useContactsList() {
  const route = useRoute()
  const router = useRouter()
  const settings = useSettingsStore()
  const contacts = useContacts()
  const summaries = useContactSummaries()
  const overviews = useContactOverviews()
  const duplicates = useContactDuplicates()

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
  const extras = computed(() => ({ overviews: overviews.data.value ?? [], duplicates: duplicates.data.value ?? [] }))
  const rows = computed(() =>
    contactRows(contacts.data.value ?? [], summaries.data.value ?? [], show.value, text.value, extras.value),
  )
  const counts = computed(() => showCounts(contacts.data.value ?? [], summaries.data.value ?? [], extras.value))

  const layout = ref<ContactLayout>(savedLayout())
  watch(layout, saveLayout)
  const sections = computed(() => contactSections(rows.value))
  const collapsed = ref<string[]>(savedCollapsed())
  watch(collapsed, saveCollapsed)
  function toggleGroup(group: string) {
    collapsed.value = collapsed.value.includes(group)
      ? collapsed.value.filter((name) => name !== group)
      : [...collapsed.value, group]
  }

  const pending = computed(() => contacts.isPending.value || summaries.isPending.value)
  const error = computed(() => contacts.error.value ?? summaries.error.value)
  const currency = computed(() => settings.baseCurrency)

  function refetch() {
    void contacts.refetch()
    void summaries.refetch()
  }

  return { show, text, rows, counts, layout, sections, collapsed, toggleGroup, pending, error, currency, refetch }
}

export type ContactsListData = ReturnType<typeof useContactsList>
