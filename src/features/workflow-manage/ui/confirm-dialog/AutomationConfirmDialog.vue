<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ArrowLeftRight } from 'lucide-vue-next'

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

import { useWorkflowActions } from '../../model/use-workflow-actions'

/**
 * «Записать?» (phone 485343, desktop 1032085): what the rule offers — where the money goes, the day and the sum —
 * with «Да, записать» and «Пропустить». The run books the values it saved, so the sum is shown, not edited.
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
const amount = ref('')
watch(
  () => props.entry?.wait_id,
  () => (amount.value = money.value?.amount ? String(money.value.amount).replace(/^-/, '') : ''),
  { immediate: true },
)
const form = useFormValidation(() => ({ amount: varies.value ? positiveAmount(amount.value) : null }), { resetOn: open })

function answer(yes: boolean, stopAsking = false) {
  const id = props.entry?.wait_id
  if (!id) return
  const typed = yes && varies.value && !stopAsking ? { amount: amount.value } : {}
  answerWait.mutate({ id, yes, stop_asking: stopAsking || undefined, ...typed }, { onSuccess: () => (open.value = false) })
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
      <FormField v-if="varies" for="automation-confirm-amount" :label="t('automations.confirm.amount')" :hint="t('backdate.amountHint')" required :error="form.error('amount')">
        <AmountInput id="automation-confirm-amount" v-model="amount" data-automation-confirm-input />
      </FormField>
      <div v-else class="flex items-center justify-between gap-3 pb-3 text-sm">
        <span class="text-muted-foreground">{{ t('automations.confirm.amount') }}</span>
        <span class="font-medium tabular-nums" data-automation-confirm-amount>
          <Money v-if="money?.amount" :amount="money.amount" :currency="money.currency ?? undefined" :decimals="2" :at="props.entry?.at" />
          <template v-else>—</template>
        </span>
      </div>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <Button class="h-11 text-base" :loading="answerWait.isPending.value" data-automation-yes @click="form.submit(() => answer(true), $event)">
          {{ t('automations.confirm.bookYes') }}
        </Button>
        <Button variant="outline" class="h-11 text-base" :disabled="answerWait.isPending.value" data-automation-skip @click="answer(false)">
          {{ t('automations.confirm.skipOnce') }}
        </Button>
      </div>
      <Button
        v-if="canStopAsking"
        variant="ghost"
        class="h-11 w-full text-base font-medium"
        :disabled="answerWait.isPending.value"
        data-automation-stop-asking
        @click="answer(true, true)"
      >
        {{ t('automations.confirm.stopAsking') }}
      </Button>
    </div>
  </Dialog>
</template>
