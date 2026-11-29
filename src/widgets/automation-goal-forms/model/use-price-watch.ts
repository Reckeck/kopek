import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { type AlertFields, alertInputOf, alertInputOfFields, fieldsOfAlert } from '@/features/price-alert-edit'
import { call } from '@/shared/api/ipc'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { PLANNING_KEYS } from '@/shared/lib/planning'

/** «Следить за ценой» (Q116): an asset, above or below, the level; the price alert's own mapping and save path. */
export function usePriceWatch(
  props: { automationId: () => string | null; account: () => string | null | undefined },
  saved: (id: string) => void,
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const alerts = useQuery({ queryKey: ['price-alerts'], queryFn: () => call<PriceAlert[]>('list_price_alerts') })
  const stored = computed(() => alerts.data.value?.find((entry) => entry.id === props.automationId()) ?? null)
  const fields = ref<AlertFields>({ asset: null, condition: 'above', price: '', currency: 'usd', once: true })
  watch(
    stored,
    (alert) => {
      if (alert) fields.value = fieldsOfAlert(alert)
    },
    { immediate: true },
  )
  const form = useFormValidation(() => ({
    asset: fields.value.asset ? null : required(''),
    price: positiveAmount(fields.value.price),
  }))
  const refresh = () => {
    for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  const save = useMutation({
    mutationFn: () => {
      const alert = stored.value
      const input = alertInputOfFields(fields.value, {
        active: alert?.active ?? true,
        storeId: (alert ? alert.store_id : props.account()) ?? undefined,
      })
      return alert
        ? call<PriceAlert>('update_price_alert', { input: { id: alert.id, alert: input } })
        : call<PriceAlert>('create_price_alert', { input })
    },
    onSuccess: (alert) => {
      refresh()
      saved(alert.id)
    },
    meta: { error: 'alert.saveFailed', success: () => t(props.automationId() ? 'alert.saved' : 'alert.created') },
  })
  const remove = useMutation({
    mutationFn: async (args: { id: string; restore: PriceAlertInput }) => {
      await call('delete_price_alert', { id: args.id })
      return args
    },
    onSuccess: refresh,
    meta: {
      error: 'alert.deleteFailed',
      success: 'alert.deleted',
      undo: async (_data, vars) => {
        await call<PriceAlert>('create_price_alert', { input: (vars as { restore: PriceAlertInput }).restore })
        refresh()
      },
    },
  })
  function removeIt(done: () => void) {
    const alert = stored.value
    if (alert) remove.mutate({ id: alert.id, restore: alertInputOf(alert) }, { onSuccess: done })
  }
  const submit = (event?: Event) => form.submit(() => save.mutate(), event)
  return { fields, stored, form, save, submit, removeIt }
}
