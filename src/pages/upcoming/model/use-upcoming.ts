import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { upcomingShown } from '@/widgets/home'
import { useUtilityProperty } from '@/widgets/utility-list'
import { useConversions } from '@/entities/currency'
import { useExpectedList } from '@/entities/expected'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { localDate } from '@/shared/lib/planning'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'

import { dayBars } from '../lib/upcoming-days'
import {
  UPCOMING_SPAN_DAYS,
  type Flow,
  feedDays,
  flowsOf,
  inTransit,
  recentDone,
  totalsOf,
  withoutCovered,
} from '../lib/upcoming-feed'

/**
 * The data of «Скоро»: the planned items of the next {@link UPCOMING_SPAN_DAYS} days (the kinds Home shows at this level),
 * the expected money (only where the level can create it, the advanced one) the totals and the per-day bars in the base currency. While the
 * homes' utilities are shown under the feed, their «Оплатить ЖКХ» and rent reminders are left out of it.
 */
export function useUpcoming() {
  const areas = useAreas()
  const settings = useSettingsStore()
  const fx = useConversions()
  const today = localDate(new Date())
  const upcoming = useQuery({
    queryKey: ['upcoming', UPCOMING_SPAN_DAYS],
    queryFn: () => call<UpcomingItem[]>('get_upcoming', { days: UPCOMING_SPAN_DAYS }),
  })
  const list = useExpectedList()
  const tree = useStoreTree()
  const expectedShown = computed(() => areas.on.value.advanced)
  const homes = useUtilityProperty()
  const reminders = useQuery({ queryKey: ['reminders'], queryFn: () => call<Reminder[]>('list_reminders') })
  const covered = computed<ReminderSource[]>(() => {
    if (!areas.shown('money-upcoming', { view: 'utilities' })) return []
    const ids = new Set(homes.properties.value.map((store) => store.id))
    const rents = (homes.items.data.value ?? []).filter(
      (item) => item.active && ids.has(item.property_id) && 'housing' in item.kind,
    )
    return [
      ...[...ids].map((id) => ({ kind: 'utilities' as const, id })),
      ...rents.map((item) => ({ kind: 'rent' as const, id: item.id })),
    ]
  })
  const items = computed(() =>
    withoutCovered(
      (upcoming.data.value ?? []).filter((item) => upcomingShown(item.kind, areas.on.value)),
      reminders.data.value ?? [],
      covered.value,
    ),
  )
  const expected = computed(() => (expectedShown.value ? (list.data.value ?? []) : []))
  const names = computed(
    () => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])),
  )
  const days = computed(() => feedDays(items.value, expected.value, today))
  const transit = computed(() => inTransit(expected.value))
  const done = computed(() => recentDone(expected.value))
  const base = computed(() => settings.baseCurrency)
  const convert = (flow: Flow) => fx.convertTo(flow.amount, flow.currency, base.value)
  const totals = computed(() => totalsOf(flowsOf(items.value, expected.value), convert))
  const bars = computed(() => dayBars(days.value, today, convert))
  const loading = computed(() => upcoming.isPending.value || (expectedShown.value && list.isPending.value))
  const error = computed(() => upcoming.error.value ?? (expectedShown.value ? list.error.value : null))
  const refetch = () => {
    void upcoming.refetch()
    if (expectedShown.value) void list.refetch()
  }
  return { expectedShown, names, days, transit, done, base, totals, bars, loading, error, refetch }
}
