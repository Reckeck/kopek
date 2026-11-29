import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { type ReminderFields, dueAtOfFields, fieldsOfReminder, reminderInputOfFields } from '@/features/reminder-edit'
import { call } from '@/shared/api/ipc'
import { required, useFormValidation } from '@/shared/lib/form'
import { PLANNING_KEYS } from '@/shared/lib/planning'

/**
 * «Напомнить» (Q116): the reminder's own fields and save path (`reminder-edit`'s mapping), read from the stored one
 * when it is edited; «Удалить» brings it back on «Отменить».
 */
export function useRemindGoal(
  props: { automationId: () => string | null; account: () => string | null | undefined },
  saved: (id: string) => void,
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const reminders = useQuery({ queryKey: ['reminders'], queryFn: () => call<Reminder[]>('list_reminders') })
  const stored = computed(() => reminders.data.value?.find((entry) => entry.id === props.automationId()) ?? null)
  const fields = ref<ReminderFields>(fieldsOfReminder(null))
  const account = props.account()
  if (account) fields.value.pay = { store_id: account, category: null }
  watch(
    stored,
    (reminder) => {
      if (reminder) fields.value = fieldsOfReminder(reminder)
    },
    { immediate: true },
  )

  const form = useFormValidation(() => ({
    text: required(fields.value.text),
    date: required(fields.value.date) ?? (dueAtOfFields(fields.value) ? null : t('validation.date')),
  }))
  const refresh = () => {
    for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  const save = useMutation({
    mutationFn: () => {
      const input = reminderInputOfFields(fields.value)
      const id = props.automationId()
      return id
        ? call<Reminder>('update_reminder', { input: { id, reminder: input } })
        : call<Reminder>('create_reminder', { input })
    },
    onSuccess: (reminder) => {
      refresh()
      saved(reminder.id)
    },
    meta: {
      error: 'reminder.saveFailed',
      success: () => t(props.automationId() ? 'reminder.saved' : 'reminder.created'),
    },
  })
  const remove = useMutation({
    mutationFn: async (args: { id: string; restore: ReminderInput }) => {
      await call('delete_reminder', { id: args.id })
      return args
    },
    onSuccess: refresh,
    meta: {
      error: 'reminder.deleteFailed',
      success: 'reminder.deleted',
      undo: async (_data, vars) => {
        await call<Reminder>('create_reminder', { input: (vars as { restore: ReminderInput }).restore })
        refresh()
      },
    },
  })
  function removeIt(done: () => void) {
    const reminder = stored.value
    if (reminder)
      remove.mutate(
        { id: reminder.id, restore: reminderInputOfFields(fieldsOfReminder(reminder)) },
        { onSuccess: done },
      )
  }
  const submit = (event?: Event) => form.submit(() => save.mutate(), event)
  return { fields, stored, form, save, submit, removeIt }
}
