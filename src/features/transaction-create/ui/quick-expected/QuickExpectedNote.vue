<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Clock } from 'lucide-vue-next'

import { type QuickExpected, windowText } from '../../lib/quick-expected'
import type { QuickKind } from '../../lib/quick-form'

/** The line under the amount (boards «Quick add — … in transit / planned»): what the state means for the money. */
const props = defineProps<{ expected: QuickExpected | null | undefined; kind: QuickKind }>()
const { t } = useI18n()
const key = computed(() => {
  const state = props.expected?.state
  if (!state) return null
  return state === 'refund' ? 'refund' : `${state}.${props.kind === 'transfer' ? 'transfer' : 'income'}`
})
</script>

<template>
  <p v-if="props.expected && key" class="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground" data-quick-expected-note>
    <Clock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    {{ t(`quickExpected.note.${key}`, { range: windowText(props.expected) }) }}
  </p>
</template>
