<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { dropMark, hasMark, MARK_FIELDS, putMark, type MarkPart } from '../lib/marks'
import BankRuleMarks from './BankRuleMarks.vue'
import BankRuleResult from './BankRuleResult.vue'

/** The marking itself: what the notification is, which mark is in hand, the words, and what comes out. */
const draft = defineModel<BankRuleDraft>({ required: true })
const props = defineProps<{ preview?: BankRulePreview; alarm: boolean }>()
const { t } = useI18n()

const KINDS: BankRuleKind[] = ['expense', 'income', 'refund', 'transfer_out', 'transfer_in', 'ignore']
const kinds = computed(() => KINDS.map((value) => ({ value, label: t(value === 'ignore' ? 'bankRule.kind.ignore' : `bankPush.kind.${value}`) })))
const kind = computed({
  get: () => draft.value.kind,
  set: (value: string) => {
    draft.value = { ...draft.value, kind: value as BankRuleKind }
  },
})
/** A skipped notification has no sum to read, only parts that change. */
const fields = computed<BankField[]>(() => (draft.value.kind === 'ignore' ? ['any'] : MARK_FIELDS))
/** The first thing still missing; the shop is the mark corrected most often. */
const field = ref<BankField>((['amount', 'currency'] as const).find((name) => !hasMark(draft.value, name)) ?? 'merchant')
watch(
  fields,
  (now) => {
    if (!now.includes(field.value)) field.value = now[0] ?? 'any'
  },
  { immediate: true },
)
const pick = (value: unknown) => {
  if (typeof value === 'string' && value) field.value = value as BankField
}
const parts = computed(() => (['title', 'text'] as const).filter((part) => draft.value[part].length > 0))
const put = (part: MarkPart, index: number) => {
  draft.value = putMark(draft.value, part, index, field.value)
}
const drop = (part: MarkPart, index: number) => {
  draft.value = dropMark(draft.value, part, index)
}
const currency = computed({
  get: () => draft.value.currency ?? '',
  set: (code: string) => {
    draft.value = { ...draft.value, currency: code ? code.toUpperCase() : null }
  },
})
const asksCurrency = computed(() => draft.value.kind !== 'ignore' && !hasMark(draft.value, 'currency'))
</script>

<template>
  <OptionPicker v-model="kind" variant="row" :options="kinds" :label="t('bankRule.kind.label')" :title="t('bankRule.kind.label')" data-bank-rule-kind />
  <div class="grid gap-2">
    <p class="text-sm text-muted-foreground">{{ t('bankRule.marks.hint') }}</p>
    <ToggleGroup
      type="single"
      variant="chip"
      size="sm"
      :spacing="2"
      class="w-full flex-wrap"
      :aria-label="t('bankRule.marks.label')"
      :model-value="field"
      @update:model-value="pick"
    >
      <ToggleGroupItem v-for="name in fields" :key="name" :value="name" :data-bank-field="name">{{ t(`bankRule.field.${name}`) }}</ToggleGroupItem>
    </ToggleGroup>
  </div>
  <div v-for="part in parts" :key="part" class="grid gap-1.5" :data-bank-part="part">
    <p class="text-sm font-medium">{{ t(`bankRule.part.${part}`) }}</p>
    <BankRuleMarks :pieces="draft[part]" :field="field" @put="(index) => put(part, index)" @drop="(index) => drop(part, index)" />
  </div>
  <FormField v-if="asksCurrency" for="bank-rule-currency" :hint="t('bankRule.currencyHint')">
    <CurrencyPicker id="bank-rule-currency" v-model="currency" :label="t('bankRule.currency')" :kinds="['fiat']" />
  </FormField>
  <BankRuleResult :preview="props.preview" :alarm="props.alarm" />
</template>
