import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { formatDayMonth, formatMoney } from '@/shared/lib/format'

import { weekReminder } from '../lib/week-reminder'

/**
 * «Напомнить через неделю» of a debt row's menu (owner 28.11, boards 849823, 1011412): a reminder for the user seven
 * days from now at the morning hour (`weekReminder`), the same as the switch of «Напомнить»; «Отменить» deletes it.
 */
export function useWeekReminder() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [['reminders'], ['upcoming'], ['calendar']]) void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: ({ name, amount, currency }: { name: string; amount: number; currency: string }) => {
      // money: plain — the reminder's own text, stored and shown as text
      const owed = formatMoney(amount, { currency, decimals: 0 })
      return call<Reminder>('create_reminder', {
        input: weekReminder(t('peopleScreen.remindDialog.selfText', { name, amount: owed })),
      })
    },
    onSuccess: refresh,
    meta: {
      error: 'peopleScreen.remindDialog.selfFailed',
      success: (data) => t('peopleScreen.remindDialog.selfDone', { date: formatDayMonth((data as Reminder).due_at) }),
      undo: async (data) => {
        await call<void>('delete_reminder', { id: (data as Reminder).id })
        refresh()
      },
    },
  })
}
