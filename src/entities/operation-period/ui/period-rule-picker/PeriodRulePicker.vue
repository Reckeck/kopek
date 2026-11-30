<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { periodLabel } from '../../lib/period-label'
import { PERIOD_RULE_PRESETS } from '../../lib/period-rule'
import { useResolvedPeriod } from '../../model/use-period-rule'
import { localDate } from '@/shared/lib/planning'
import { OptionPicker } from '@/shared/ui/option-picker'

import { CUSTOM_KINDS, type CustomRule, type RuleChoice, ruleOf } from '../../lib/period-rule-draft'

/**
 * A default period rule (a category's «Период по умолчанию», a template's «За что», spec redesign-b B3, B13): «нет», the
 * five ready rules, or «свой» (a kind and how many of them from the money date's, a half for a half-month). A line
 * under it says what the rule gives today, as the core resolves it (`resolve_period_rule`); a new income or expense in
 * the category or from the template gets that period in its «За что» chip. `label` names the line.
 */
const props = defineProps<{ label?: string }>()
const choice = defineModel<RuleChoice>('choice', { required: true })
const custom = defineModel<CustomRule>('custom', { required: true })
const { t } = useI18n()
const today = localDate(new Date())

const options = computed(() => [
  { value: '', label: t('periodRule.none') },
  ...PERIOD_RULE_PRESETS.map((rule) => ({ value: rule, label: t(`period.rule.${rule}`) })),
  { value: 'custom', label: t('periodRule.custom'), hint: t('periodRule.customHint') },
])
const choiceModel = computed({ get: () => choice.value as string, set: (value: string) => (choice.value = value as RuleChoice) })
const kinds = computed(() => CUSTOM_KINDS.map((kind) => ({ value: kind, label: t(`period.kind.${kind}`) })))
/** How many units from the money date's: a short list instead of typing a signed number on a phone. */
const OFFSETS = [-3, -2, -1, 0, 1, 2, 3]
const offsetName = (value: number) =>
  value === -1 ? t('periodRule.offsetPrev') : value === 0 ? t('periodRule.offsetSame') : value === 1 ? t('periodRule.offsetNext') : ''
const offsets = computed(() =>
  OFFSETS.map((value) => ({ value: String(value), label: value > 0 ? `+${value}` : String(value), hint: offsetName(value) || undefined })),
)
const halves = computed(() => [
  { value: '', label: t('periodRule.halfSame') },
  { value: 'first', label: t('periodRule.half.first') },
  { value: 'second', label: t('periodRule.half.second') },
])
function field<Key extends keyof CustomRule>(key: Key) {
  return computed({
    get: () => String(custom.value[key]),
    set: (value: string) => {
      custom.value = { ...custom.value, [key]: key === 'offset' ? Number(value) : value }
    },
  })
}
const kind = field('kind')
const offset = field('offset')
const half = field('half')

const rule = computed(() => ruleOf(choice.value, custom.value))
const resolved = useResolvedPeriod(rule, today)
const preview = computed(() => {
  const period = rule.value ? resolved.data.value : null
  return period ? t('periodRule.today', { period: periodLabel(period, t, today) }) : t('periodRule.noneHint')
})
</script>

<template>
  <div class="grid [&>*]:border-b [&>*]:border-border" data-period-rule>
    <OptionPicker
      v-model="choiceModel"
      variant="row"
      :label="props.label ?? t('periodRule.label')"
      :title="props.label ?? t('periodRule.label')"
      :options="options"
      data-period-rule-choice
    />
    <template v-if="choice === 'custom'">
      <OptionPicker v-model="kind" variant="row" :label="t('periodRule.kind')" :title="t('periodRule.kind')" :options="kinds" />
      <OptionPicker
        v-model="offset"
        variant="row"
        :label="t('periodRule.offset')"
        :title="t('periodRule.offset')"
        :options="offsets"
        data-period-rule-offset
      />
      <OptionPicker
        v-if="custom.kind === 'half'"
        v-model="half"
        variant="row"
        :label="t('periodRule.halfLabel')"
        :title="t('periodRule.halfLabel')"
        :options="halves"
      />
    </template>
    <p class="border-b-0! py-2 text-xs text-muted-foreground" data-period-rule-preview>{{ preview }}</p>
  </div>
</template>
