import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { MINE_KEY } from '@/widgets/automation-list'
import { call } from '@/shared/api/ipc'

import { regularLists } from '../lib/regular-rows'

/** «Регулярные» (boards 481915, 1028828): the repeats and schemes that book money, the subscriptions apart. */
export function useRegular() {
  const mine = useQuery({
    queryKey: MINE_KEY,
    queryFn: () => call<MineItem[]>('list_my_automations'),
    placeholderData: keepPreviousData,
  })
  const automations = useQuery({
    queryKey: ['automations'],
    queryFn: () => call<Automation[]>('list_automations'),
    placeholderData: keepPreviousData,
  })
  const lists = computed(() => regularLists(mine.data.value ?? [], automations.data.value ?? []))
  const pending = computed(() => mine.isPending.value || automations.isPending.value)
  const error = computed(() => mine.error.value ?? automations.error.value)
  const retry = () => {
    void mine.refetch()
    void automations.refetch()
  }
  return { lists, automations, pending, error, retry }
}
