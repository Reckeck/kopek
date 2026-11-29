import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from './ipc'

/**
 * The typed-contacts reads (spec «Typed contacts»): every key starts with `contacts`, so a contact save (which
 * invalidates `['contacts']`) refreshes them all.
 */

/** Every contact with its company columns, roles and what it lacks («Дозаполнить»), archived ones too. */
export const useContactOverviews = () =>
  useQuery({
    queryKey: ['contacts', 'overviews'],
    queryFn: () =>
      call<ContactOverview[]>('list_contact_overviews', { input: { missing_only: false, include_archived: true } }),
  })

/** Pairs of contacts that look like one («Похоже на …»), without those marked «Это разные». */
export const useContactDuplicates = () =>
  useQuery({ queryKey: ['contacts', 'duplicates'], queryFn: () => call<ContactDuplicate[]>('list_contact_duplicates') })

/** The fields the editor asks a company of a country for, which of them are required. */
export const useRequisiteFields = (country: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => ['contacts', 'requisite-fields', toValue(country).trim().toUpperCase()]),
    placeholderData: keepPreviousData,
    queryFn: () => call<RequisiteFieldSet>('get_requisite_fields', { country: toValue(country) }),
  })

/** The company requisites in effect on a day (`YYYY-MM-DD`); `enabled` waits for a picked version. */
export const useContactRequisitesAt = (contactId: MaybeRefOrGetter<string>, date: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => ['contacts', 'requisites-at', toValue(contactId), toValue(date)]),
    placeholderData: keepPreviousData,
    enabled: computed(() => Boolean(toValue(contactId) && toValue(date))),
    queryFn: () =>
      call<RequisitesSnapshot | null>('get_contact_requisites_at', {
        input: { contact_id: toValue(contactId), date: toValue(date) },
      }),
  })
