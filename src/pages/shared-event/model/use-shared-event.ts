import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'

import {
  ME,
  myBalance,
  naiveTransfers,
  offPlan,
  planRows,
  purchaseCount,
  purchaseRows,
  shareRows,
  transferRows,
} from '../lib/event-rows'

/** Everything under it is refreshed by any change to an event: the list, the event, the contact blocks. */
export const SHARED_EVENTS_KEY = ['shared-events']

/** What a change to an event touches beyond it: the debts with people, the operations, the wallets; resolves once they are fresh. */
export function useEventSync() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      [SHARED_EVENTS_KEY, ['contacts'], ['transactions'], STORE_TREE_QUERY_KEY].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    )
}

/**
 * One shared event (`get_shared_event`, boards 850508 / 852491) and what its screen shows of it. No placeholder: another
 * event's purchases must not show under this one's title.
 */
export function useSharedEvent(id: MaybeRefOrGetter<string>) {
  const { t } = useI18n()
  const query = useQuery({
    // no placeholder: another event's purchases must not show under this one's title
    queryKey: computed(() => [...SHARED_EVENTS_KEY, 'detail', toValue(id)]),
    queryFn: () => call<SharedEventView>('get_shared_event', { id: toValue(id) }),
    enabled: computed(() => !!toValue(id)),
  })
  const view = computed(() => query.data.value ?? null)
  const event = computed(() => view.value?.event ?? null)
  const currency = computed(() => event.value?.currency ?? '')
  const nameOf = (person: string) =>
    person === ME ? t('eventScreen.you') : (view.value?.people.find((entry) => entry.id === person)?.name ?? '')
  /** The contact behind a participant, when they are one (me and guests have none). */
  const contactOf = (person: string) => view.value?.people.find((entry) => entry.id === person)?.contact_id ?? null
  /** In a line under a title: «вы» lower-case, a name as is. */
  const buyerName = (person: string) => (person === ME ? t('eventScreen.youLower') : nameOf(person))
  /** «Петя → вам», «Вы → Петя», «Аня → Петя»: names are not declined, «вам» is the only case. */
  const transferTitle = (from: string, to: string) =>
    `${nameOf(from)} → ${to === ME ? t('eventScreen.toYou') : nameOf(to)}`
  const spent = computed(() => Number(view.value?.totals.spent ?? 0))
  const people = computed(() => view.value?.people.length ?? 0)

  return {
    query,
    view,
    event,
    currency,
    nameOf,
    contactOf,
    buyerName,
    transferTitle,
    spent,
    people,
    perPerson: computed(() => (people.value ? spent.value / people.value : 0)),
    purchases: computed(() => (view.value ? purchaseRows(view.value) : [])),
    transfers: computed(() => (view.value ? transferRows(view.value) : [])),
    naive: computed(() => (view.value ? naiveTransfers(view.value) : 0)),
    shares: computed(() => (view.value ? shareRows(view.value) : [])),
    plan: computed(() => (view.value ? planRows(view.value) : [])),
    offPlan: computed(() => (view.value ? offPlan(view.value) : { titles: [], amount: 0 })),
    mine: computed(() => (view.value ? myBalance(view.value) : 0)),
    purchaseCount: computed(() => (view.value ? purchaseCount(view.value) : 0)),
  }
}

export type SharedEventData = ReturnType<typeof useSharedEvent>
