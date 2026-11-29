<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import { ME, settleSide, type TransferRow } from '../lib/event-rows'
import { useCloseEvent } from '../model/use-settle'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Закрыть «Шашлыки»» (phone 851634, desktop 1012953): the payments already made (checked, with when) and the ones
 * still waiting (a check opens the payment), what is left after rounding — written off or moved onto the others — the
 * term of the open debts, «Закрыть событие» (to the archive) and «Позже».
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ pay: [row: TransferRow] }>()
const { t } = useI18n()

const view = computed(() => props.data.view.value)
const organizer = computed(() => view.value?.event.organizer ?? ME)
const label = (from: string, to: string) => props.data.transferTitle(from, to)
const done = computed(() =>
  (view.value?.event.settlements ?? []).map((settlement) => {
    const toOrganizer = settlement.direction === 'to_organizer'
    const from = toOrganizer ? settlement.participant_id : organizer.value
    const to = toOrganizer ? organizer.value : settlement.participant_id
    const kind = settlement.kind === 'transfer' ? (to === ME ? 'received' : 'sent') : settlement.kind
    return { id: settlement.id, title: label(from, to), amount: settlement.amount, line: t(`eventScreen.close.done.${kind}`, { date: formatDayMonth(settlement.at) }) }
  }),
)
const step = computed(() => Number(view.value?.event.rounding_step ?? 1) || 1)
/** Debts smaller than the rounding step: what is «left after rounding». */
const rest = computed(() => props.data.transfers.value.filter((row) => row.amount < step.value))
const restAmount = computed(() => rest.value.reduce((sum, row) => sum + row.amount, 0))
const waiting = computed(() => props.data.transfers.value.filter((row) => row.amount >= step.value))
const restKind = ref<'write_off' | 'reassign'>('write_off')
const due = ref('')
watch(open, (now) => {
  if (!now) return
  restKind.value = 'write_off'
  due.value = ''
})

const close = useCloseEvent(() => (open.value = false))
function submit() {
  const current = view.value
  if (!current) return
  close.mutate({
    eventId: current.event.id,
    title: current.event.title,
    remainder: rest.value.map((row) => ({ participant: settleSide(row, organizer.value).participant, kind: restKind.value })),
    due: due.value ? waiting.value.map((row) => ({ participant: settleSide(row, organizer.value).participant, at: due.value })) : [],
  })
}
const ROW = 'flex min-h-16 items-center gap-3 py-2'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="event-settle" :title="t('eventScreen.close.title', { title: view?.event.title ?? '' })">
    <div class="grid gap-1" data-event-settle>
      <div class="divide-y divide-border" :class="rest.length > 0 || waiting.length > 0 ? 'border-b border-border' : ''">
        <div v-for="row in done" :key="row.id" :class="ROW" :data-settled="row.id">
          <div class="min-w-0 flex-1">
            <p class="truncate text-base font-medium">{{ row.title }} <Money :amount="row.amount" :currency="props.data.currency.value" :decimals="0" /></p>
            <p class="truncate text-sm text-muted-foreground">{{ row.line }}</p>
          </div>
          <Checkbox :model-value="true" disabled :aria-label="row.title" />
        </div>
        <div v-for="row in waiting" :key="`${row.from}-${row.to}`" :class="ROW" :data-waiting="`${row.from}-${row.to}`">
          <div class="min-w-0 flex-1">
            <p class="truncate text-base font-medium">{{ label(row.from, row.to) }} <Money :amount="row.amount" :currency="props.data.currency.value" :decimals="0" /></p>
            <p class="truncate text-sm text-muted-foreground">{{ t('eventScreen.close.waiting') }}</p>
          </div>
          <Checkbox :model-value="false" :aria-label="label(row.from, row.to)" @update:model-value="emit('pay', row)" />
        </div>
      </div>
      <template v-if="rest.length">
        <p class="pt-3 text-xs text-muted-foreground">{{ t('eventScreen.close.rest') }}</p>
        <RadioGroup v-model="restKind" class="gap-0 divide-y divide-border" :class="waiting.length > 0 ? 'border-b border-border' : ''">
          <div class="flex min-h-13 items-center justify-between gap-3">
            <Label for="event-rest-off" class="text-base font-medium">
              {{ t('eventScreen.close.writeOff') }} <Money :amount="restAmount" :currency="props.data.currency.value" :decimals="0" />
            </Label>
            <RadioGroupItem id="event-rest-off" value="write_off" />
          </div>
          <div class="flex min-h-13 items-center justify-between gap-3">
            <Label for="event-rest-move" class="text-base font-medium">{{ t('eventScreen.close.reassign') }}</Label>
            <RadioGroupItem id="event-rest-move" value="reassign" />
          </div>
        </RadioGroup>
      </template>
      <DateTimePicker
        v-if="waiting.length"
        v-model="due"
        mode="date"
        :row-label="t('eventScreen.close.due')"
        :placeholder="t('eventScreen.close.noDue')"
      />
      <!-- The board's actions sit right under the rows, without the footer's rule. -->
      <div class="flex w-full gap-2 pt-1">
        <Button class="h-11 flex-1 text-base" :loading="close.isPending.value" data-event-close @click="submit">{{ t('eventScreen.close.submit') }}</Button>
        <Button variant="outline" class="h-11 px-5 text-base" data-event-later @click="open = false">{{ t('eventScreen.close.later') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
