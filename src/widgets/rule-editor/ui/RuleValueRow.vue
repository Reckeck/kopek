<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { SettingRow } from '@/shared/ui/setting-row'

/**
 * A row of the rule editor whose value is typed, not picked («Сколько», «Ниже», «Текст»): the
 * name left, the value and `›` right, the field in a sheet on a phone and a popover on a desktop.
 */
const props = defineProps<{ label: string; shown: string; placeholder: string; kind: 'amount' | 'text' }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const open = ref(false)
const typed = ref('')

watch(open, (value) => {
  if (value) typed.value = model.value
})

function done() {
  model.value = typed.value.trim()
  open.value = false
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.label" overlay="rule-value" width="sm:w-80" align="end" show-title>
    <template #trigger>
      <SettingRow :label="props.label" :value="props.shown || props.placeholder" :muted="!props.shown" />
    </template>
    <form class="grid gap-3" @submit.prevent="done">
      <AmountInput v-if="props.kind === 'amount'" v-model="typed" :aria-label="props.label" :calculator="false" />
      <Input v-else v-model="typed" :aria-label="props.label" maxlength="120" />
      <Button type="submit">{{ t('rule.done') }}</Button>
    </form>
  </AdaptivePanel>
</template>
