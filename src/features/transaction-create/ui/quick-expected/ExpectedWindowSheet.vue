<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { localDay } from '@/shared/lib/datetime'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { EXPECTED_WINDOWS, type QuickExpected, type QuickExpectedState, windowOf, windowText } from '../../lib/quick-expected'

/**
 * Board «In transit options» / «Expect refund»: when the money comes — «до 3 / 10 / 30 / 60 дней» from today. «Готово»
 * gives the window; the line under the chips says it.
 */
const props = defineProps<{ state: QuickExpectedState }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [expected: QuickExpected] }>()
const { t } = useI18n()
const days = ref<number>(10)
watch(
  open,
  (isOpen) => {
    if (isOpen) days.value = props.state === 'refund' ? 30 : 10
  },
  { immediate: true },
)
const window = () => windowOf(props.state, localDay(), days.value)
function pick(value: unknown) {
  if (typeof value === 'string' && value) days.value = Number(value)
}
function done() {
  emit('done', window())
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open" :title="t(`quickExpected.sheet.${props.state}`)" size="sheet" overlay="quick-expected-window">
    <div class="grid gap-3" data-quick-expected-window>
      <p class="text-sm text-muted-foreground">{{ t('quickExpected.comes') }}</p>
      <ToggleGroup
        type="single"
        variant="chip"
        :spacing="2"
        class="flex-wrap justify-start"
        :aria-label="t('quickExpected.comes')"
        :model-value="String(days)"
        @update:model-value="pick"
      >
        <ToggleGroupItem v-for="value in EXPECTED_WINDOWS" :key="value" :value="String(value)" class="h-10 px-4 text-sm" :data-quick-expected-days="value">
          {{ t('quickExpected.within', { days: value }) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <p class="text-sm" data-quick-expected-range>{{ t('quickExpected.range', { range: windowText(window()) }) }}</p>
      <p v-if="props.state !== 'planned'" class="text-xs text-muted-foreground">{{ t(`quickExpected.sheetHint.${props.state}`) }}</p>
    </div>
    <template #footer>
      <Button class="h-11 flex-1" data-quick-expected-done @click="done">{{ t('quickExpected.done') }}</Button>
    </template>
  </Dialog>
</template>
