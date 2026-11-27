<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type SharedEventData, useEventSync } from '../model/use-shared-event'

/**
 * «Позиция ›» of «Купить» (board 850637): an item of the plan — what to buy and how much it should cost. The board has
 * no sheet for it, so it is the plain form dialog (`add_shared_item`); «Отменить» deletes the item again.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()
const sync = useEventSync()

const title = ref('')
const planned = ref('')
watch(open, (now) => {
  if (!now) return
  title.value = ''
  planned.value = ''
})
const form = useFormValidation(() => ({ title: required(title.value), planned: positiveAmount(planned.value) }), { resetOn: open })

interface PlanAdd {
  eventId: string
  item: SharedItemDraft
}
const add = useMutation({
  mutationFn: ({ eventId, item }: PlanAdd) => call<SharedEventView>('add_shared_item', { input: { event_id: eventId, item } }),
  onSuccess: () => {
    sync()
    open.value = false
  },
  meta: {
    error: 'eventScreen.planAdd.failed',
    success: (_data, vars) => t('eventScreen.planAdd.done', { title: (vars as PlanAdd).item.title }),
    undo: async (data, vars) => {
      const added = (data as SharedEventView).event.items.at(-1)
      if (added) await call('delete_shared_item', { input: { event_id: (vars as PlanAdd).eventId, item_id: added.id } })
      sync()
    },
  },
})

function submit(event: Event) {
  const eventId = props.data.event.value?.id
  if (!eventId) return
  form.submit(() => {
    add.mutate({
      eventId,
      item: { title: title.value.trim(), unit: '', category_id: null, plan: { qty: '1', price: planned.value.trim(), price_mode: 'total' }, cancelled: false },
    })
  }, event)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="event-plan-item"
    size="sheet"
    overlay="event-plan-item"
    :title="t('eventScreen.planAdd.title')"
    :submit-label="t('eventScreen.planAdd.submit')"
    :pending="add.isPending.value"
    phone-submit-only
    @submit="submit"
  >
    <FormField for="event-plan-title" :label="t('eventScreen.purchase.what')" required :error="form.error('title')">
      <Input id="event-plan-title" v-model="title" class="h-12 text-base" autocomplete="off" />
    </FormField>
    <FormField for="event-plan-sum" :label="t('eventScreen.planned')" required :error="form.error('planned')">
      <AmountInput id="event-plan-sum" v-model="planned" :calculator="false" placeholder="0" :aria-invalid="Boolean(form.error('planned')) || undefined">
        <template #suffix>{{ currencySymbol(props.data.currency.value) }}</template>
      </AmountInput>
    </FormField>
  </FormDialog>
</template>
