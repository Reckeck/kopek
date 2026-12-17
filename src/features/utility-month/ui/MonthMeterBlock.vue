<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight, ChevronRight } from 'lucide-vue-next'

import { formatQuantity } from '@/shared/lib/format'
import { prettyFormula } from '@/shared/lib/utility-formula'
import { AmountInput } from '@/shared/ui/amount-input'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible'
import { Input } from '@/shared/ui/input'
import { TapHint } from '@/shared/ui/tap-hint'

import type { MeterSummary } from '../lib/meter-sum'
import { useFormulaIssue } from '../model/use-formula-issue'
import { useMonthMeterEdit, useTypedReadingId } from '../model/use-month-meter-edit'

/**
 * «Показания и формула» of one meter in the month chosen (spec M8): was → now, the used, how the reading came, the
 * formula in force. A month still to pay keeps its formula in the sheet (it travels with the payment); a paid month
 * saves the reading and the operation's formula at once.
 */
const props = defineProps<{
  itemId: string
  period: string
  unit: string
  tariff: string
  paid: boolean
  summary: MeterSummary
  /** The formula that prices the month: the typed or the operation's, else the rate's; empty = tariff × used. */
  inForce: string
  /** What stands in the field: the month's own formula typed, or the operation's. */
  own: string
  /** The block's title; the month sheet's «Показания и формула» when not given. */
  title?: string
  /** The formula field's name; «Формула этого месяца» when not given (the operation card says «для этой операции»). */
  formulaLabel?: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ formula: [value: string] }>()
const { t } = useI18n()

const { saveFormula, saveReading } = useMonthMeterEdit(() => props.itemId, () => props.period)
const typedId = useTypedReadingId(() => props.itemId, () => props.period, () => props.paid && open.value)
const draft = ref<string | null>(null)
const readingDraft = ref<string | null>(null)
const field = computed(() => (props.paid ? (draft.value ?? props.own) : props.own))
const issue = useFormulaIssue(() => field.value, () => props.tariff)
const formulaId = computed(() => `month-formula-${props.itemId}`)
const formulaName = computed(() => props.formulaLabel ?? t('utilityMonth.meter.formula'))
const readingValue = computed(() => readingDraft.value ?? props.summary.reading ?? '')
const shown = computed(() => (props.inForce.trim() ? prettyFormula(props.inForce) : t('utilityMonth.meter.byTariff')))
const quantity = (value: string | null) => (value === null ? '—' : formatQuantity(value, 3))

function type(value: string) {
  if (props.paid) draft.value = value
  else emit('formula', value)
}
function reset() {
  if (!props.paid) return emit('formula', '')
  draft.value = null
  saveFormula.mutate(null)
}
const saveOwn = () => saveFormula.mutate(field.value.trim() || null, { onSuccess: () => (draft.value = null) })
const saveValue = () =>
  saveReading.mutate({ value: readingValue.value.trim(), typedId: typedId.value }, { onSuccess: () => (readingDraft.value = null) })

async function focusFormula() {
  open.value = true
  await nextTick()
  await nextTick()
  document.getElementById(formulaId.value)?.focus()
}
defineExpose({ focusFormula })
</script>

<template>
  <Collapsible v-model:open="open" data-month-meter>
    <CollapsibleTrigger class="touch-hit flex min-h-8 items-center gap-1 text-sm text-muted-foreground" data-month-meter-toggle>
      <ChevronRight class="size-4 transition-transform" :class="open && 'rotate-90'" aria-hidden="true" />
      {{ props.title ?? t('utilityMonth.meter.title') }}
    </CollapsibleTrigger>
    <CollapsibleContent class="grid gap-2 pb-1 pt-1">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums" data-meter-line>
        <span>{{ quantity(props.summary.previous) }}</span>
        <ArrowRight class="size-4 text-muted-foreground" aria-hidden="true" />
        <span class="font-medium" data-meter-reading>{{ quantity(props.summary.reading) }}</span>
        <span class="text-muted-foreground" data-meter-used>
          {{ t('utilityMonth.meter.used') }} {{ quantity(props.summary.consumption) }} {{ props.unit }}
        </span>
        <TapHint v-if="props.summary.source === 'from_sum'" :hint="t('utilityMonth.meter.fromSumHint')">
          <Badge variant="neutral" data-meter-source="from_sum">{{ t('utilityMonth.meter.fromSum') }}</Badge>
        </TapHint>
        <Badge v-else-if="props.summary.source" variant="outline" data-meter-source="typed">{{ t('utilityMonth.meter.typed') }}</Badge>
      </div>
      <div v-if="props.paid" class="grid grid-cols-[1fr_auto] items-center gap-2">
        <AmountInput
          :model-value="readingValue"
          :calculator="false"
          :aria-label="t('utilityMonth.meter.readingLabel')"
          class="min-w-0 [&_input]:text-base"
          data-meter-reading-input
          @update:model-value="readingDraft = String($event)"
        />
        <Button type="button" variant="outline" size="sm" :disabled="saveReading.isPending.value" data-meter-reading-save @click="saveValue">
          {{ t('utilityMonth.meter.saveReading') }}
        </Button>
      </div>
      <p class="text-sm text-muted-foreground" data-meter-formula>
        <TapHint :label="formulaName" :hint="t('utilityMonth.meter.formulaHint')" />: {{ shown }}
      </p>
      <Input
        :id="formulaId"
        :model-value="field"
        :placeholder="shown"
        :aria-label="formulaName"
        :aria-invalid="issue ? true : undefined"
        autocomplete="off"
        spellcheck="false"
        data-meter-formula-input
        @update:model-value="type(String($event))"
      />
      <p v-if="issue" class="text-xs text-destructive" role="alert" data-invalid>{{ issue }}</p>
      <div class="flex flex-wrap items-center gap-2">
        <Button v-if="props.paid" type="button" size="sm" :disabled="saveFormula.isPending.value" data-meter-formula-save @click="saveOwn">
          {{ t('utilityMonth.meter.save') }}
        </Button>
        <Button v-if="props.own.trim() || draft" type="button" variant="outline" size="sm" data-meter-formula-reset @click="reset">
          {{ t('utilityMonth.meter.reset') }}
        </Button>
      </div>
    </CollapsibleContent>
  </Collapsible>
</template>
