<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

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
      <Button
        type="button"
        variant="ghost"
        class="h-auto w-full justify-between gap-3 rounded-none px-0 py-3 font-normal hover:bg-transparent
          active:bg-transparent data-[state=open]:bg-transparent"
      >
        <span class="shrink-0 text-body text-muted-foreground">{{ props.label }}</span>
        <span class="ml-auto min-w-0 truncate text-right text-body font-medium" :class="!props.shown && 'text-muted-foreground'">
          {{ props.shown || props.placeholder }}
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <form class="grid gap-3" @submit.prevent="done">
      <AmountInput v-if="props.kind === 'amount'" v-model="typed" :aria-label="props.label" :calculator="false" />
      <Input v-else v-model="typed" :aria-label="props.label" maxlength="120" />
      <Button type="submit">{{ t('rule.done') }}</Button>
    </form>
  </AdaptivePanel>
</template>
