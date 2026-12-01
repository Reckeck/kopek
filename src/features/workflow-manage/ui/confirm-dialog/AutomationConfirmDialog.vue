<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ArrowLeftRight, ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { formatDayMonth } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { IconBadge } from '@/shared/ui/icon-badge'

import { useBookAnswer } from '../../model/use-book-answer'
import { useWorkflowActions } from '../../model/use-workflow-actions'

/**
 * «Записать?» (phone 485343, desktop 1032085): what the rule offers — where the money goes, the day and the sum —
 * with «Да, записать» and «Пропустить». «Сумма ›» lets the sum be changed before booking (owner, 01.12): the run books
 * the typed one; «Отменить» in the toast removes what was booked.
 * «Больше не спрашивать» (an automation only, not a scheme) books it and switches the rule to book by itself.
 * A repeat whose amount differs every time («Меняется») asks the amount here, the estimate filled in (Q62); a question
 * made «задним числом» shows the day it is for, and «да» books on that day.
 */
const props = defineProps<{ entry: JournalEntry | null; storeName: (id: string) => string }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { answerWait } = useWorkflowActions()
const categories = useCategories()

const money = computed(() => props.entry?.money ?? null)
const from = computed(() => (money.value?.from_store ? props.storeName(money.value.from_store) : ''))
const into = computed(() => (money.value?.to_store ? props.storeName(money.value.to_store) : ''))
const category = computed(() => (money.value?.category ? categoryKeyLabel(money.value.category, categories.data.value, t) : ''))
const what = computed(() => (from.value && into.value ? `${from.value} → ${into.value}` : from.value || into.value || category.value || props.entry?.name || ''))
/** The day the operation gets: a back-dated question's own, else the run's. */
const day = computed(() => props.entry?.as_of ?? props.entry?.at ?? '')
const line = computed(() => [props.entry ? formatDayMonth(day.value) : '', category.value && from.value && into.value ? '' : category.value, props.entry?.note ?? '']
  .filter(Boolean)
  .join(' · '))

/** A scheme's question is part of its graph: only an automation's form can drop it. */
const canStopAsking = computed(() => props.entry?.kind === 'repeat')

const automations = useQuery({ queryKey: ['automations'], queryFn: () => call<Automation[]>('list_automations') })
const varies = computed(
  () => props.entry?.kind === 'repeat' && automations.data.value?.find((item) => item.id === props.entry?.source_id)?.amount_mode === 'varies',
)
const offered = computed(() => (money.value?.amount ? String(money.value.amount).replace(/^-/, '') : ''))
const amount = ref('')
/** «Сумма ›» opened: the sum is a field (a repeat whose amount differs every time always asks it, Q62). */
const editing = ref(false)
watch(
  () => props.entry?.wait_id,
  () => {
    amount.value = offered.value
    editing.value = false
  },
  { immediate: true },
)
const asksAmount = computed(() => varies.value || editing.value)
/** A changed sum is booked as typed; «Больше не спрашивать» books the rule's own, so it waits until the sum is back. */
const changed = computed(() => asksAmount.value && Number(amount.value) !== Number(offered.value))
const form = useFormValidation(() => ({ amount: asksAmount.value ? positiveAmount(amount.value) : null }), { resetOn: open })
const book = useBookAnswer()
const busy = computed(() => answerWait.isPending.value || book.isPending.value)

function answer(yes: boolean, stopAsking = false) {
  const id = props.entry?.wait_id
  if (!id) return
  const close = { onSuccess: () => (open.value = false) }
  if (yes && !stopAsking) return book.mutate({ id, amount: varies.value || changed.value ? amount.value : undefined }, close)
  answerWait.mutate({ id, yes, stop_asking: stopAsking || undefined }, close)
}
</script>

<template>
  <Dialog overlay="automation-confirm" v-model:open="open" plain size="sheet" :title="t('automations.confirm.bookTitle')">
    <div class="grid gap-3" data-automation-confirm>
      <p class="text-sm text-muted-foreground">{{ t('automations.confirm.offers', { name: props.entry?.name ?? '' }) }}</p>
      <div class="flex items-center gap-3 border-b border-border pb-3">
        <IconBadge :icon="ArrowLeftRight" size="md" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-base font-medium">{{ what }}</span>
          <span class="block truncate text-sm text-muted-foreground">{{ line }}</span>
        </span>
        <Money v-if="money?.amount" class="shrink-0 text-base" :amount="money.amount" :currency="money.currency ?? undefined" :decimals="0" :at="props.entry?.at" />
      </div>
      <FormField
        v-if="asksAmount"
        for="automation-confirm-amount"
        :label="t('automations.confirm.amount')"
        :hint="varies ? t('backdate.amountHint') : undefined"
        required
        :error="form.error('amount')"
      >
        <AmountInput id="automation-confirm-amount" v-model="amount" data-automation-confirm-input />
      </FormField>
      <Button
        v-else
        variant="ghost"
        size="block"
        class="w-full justify-between gap-3 rounded-none px-0 pb-3 text-sm font-normal"
        :disabled="!money?.amount"
        data-automation-confirm-edit
        @click="editing = true"
      >
        <span class="text-muted-foreground">{{ t('automations.confirm.amount') }}</span>
        <span class="flex items-center gap-1 font-medium tabular-nums" data-automation-confirm-amount>
          <Money v-if="money?.amount" :amount="money.amount" :currency="money.currency ?? undefined" :decimals="2" :at="props.entry?.at" />
          <template v-else>—</template>
          <ChevronRight v-if="money?.amount" class="size-4 text-muted-foreground" />
        </span>
      </Button>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <Button class="h-11 text-base" :loading="book.isPending.value" :disabled="busy" data-automation-yes @click="form.submit(() => answer(true), $event)">
          {{ t('automations.confirm.bookYes') }}
        </Button>
        <Button variant="outline" class="h-11 text-base" :disabled="busy" data-automation-skip @click="answer(false)">
          {{ t('automations.confirm.skipOnce') }}
        </Button>
      </div>
      <Button
        v-if="canStopAsking"
        variant="ghost"
        class="h-11 w-full text-base font-medium"
        :disabled="busy || changed"
        data-automation-stop-asking
        @click="answer(true, true)"
      >
        {{ t('automations.confirm.stopAsking') }}
      </Button>
    </div>
  </Dialog>
</template>
