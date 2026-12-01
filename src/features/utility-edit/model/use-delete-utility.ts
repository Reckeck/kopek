import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'

/** «Удалить счёт»: the item goes with its readings; the caller confirms first and closes its sheet in `done`. */
export function useDeleteUtility(done: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call('delete_utility_item', { id }),
    onSuccess: () => {
      for (const queryKey of [['utilities'], ['utility-trend'], ['utility-bill'], ...PLANNING_KEYS])
        void queryClient.invalidateQueries({ queryKey })
      done()
    },
    meta: { error: 'utilities.deleteFailed', success: 'utilities.deleted' },
  })
}
