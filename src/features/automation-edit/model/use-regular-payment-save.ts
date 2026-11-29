import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'

import type { RegularFields } from '../lib/regular-payment'
import { regularInputOf, reminderInputOf } from '../lib/regular-payment'

export interface RegularSave {
  automation: Automation | null
  fields: RegularFields
  schedule: Schedule
  template: TransactionInput
  name: string
  /** The first date it fires, RFC3339: a reminder starts there. */
  firstAt: string
}

/**
 * «Сохранить» of the regular payment: a repeat is made or changed; «Только напомнить» makes a repeating reminder
 * instead, and a repeat that turns into one is removed (its runs stay in the journal).
 */
export function useRegularPaymentSave(done: () => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ automation, fields, schedule, template, name, firstAt }: RegularSave) => {
      if (fields.mode === 'remind') {
        await call<Reminder>('create_reminder', { input: reminderInputOf(fields, schedule, name, firstAt) })
        if (automation) await call('delete_automation', { id: automation.id })
        return 'reminder' as const
      }
      const input = regularInputOf(fields, schedule, template, {
        name,
        active: automation?.active ?? true,
        preset: automation?.preset ?? null,
        time: automation?.time ?? null,
        operationTemplateId: automation?.operation_template_id,
      })
      if (automation) await call<Automation>('update_automation', { input: { id: automation.id, automation: input } })
      else await call<Automation>('create_automation', { input })
      return automation ? ('saved' as const) : ('created' as const)
    },
    onSuccess: () => {
      for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
      done()
    },
    meta: {
      error: 'automation.saveFailed',
      success: (outcome, input) => ({
        text: outcome === 'reminder' ? t('regularPayment.toReminder') : t(`automation.${String(outcome)}`),
        description: (input as RegularSave).name,
      }),
    },
  })
}
