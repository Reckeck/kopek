<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * The headline of a card while a span is picked on its chart: what the slot says (the change, the sum) «за 12 мар –
 * 4 июн», and a «×» that takes the span off. The card gives the line its own size and colour.
 */
/** `as`: `span` inside a line that is a paragraph already (a card head's subtitle). */
const props = withDefaults(defineProps<{ label: string; as?: 'p' | 'span' }>(), { as: 'p' })
const emit = defineEmits<{ clear: [] }>()
const { t } = useI18n()
</script>

<template>
  <component :is="props.as" class="flex min-w-0 items-center gap-1" data-chart-span-head>
    <span class="min-w-0 truncate tabular-nums"><slot /> {{ t('chartSpan.over', { range: props.label }) }}</span>
    <Button variant="ghost" size="icon-xs" class="shrink-0 text-muted-foreground" :aria-label="t('chartSpan.clear')" data-chart-span-clear @click="emit('clear')">
      <X class="size-3.5" />
    </Button>
  </component>
</template>
