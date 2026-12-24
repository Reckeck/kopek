<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { type ReportBasis, useReportBasisStore } from '@/shared/store'
import { Button } from '@/shared/ui/button'

import type { BasisDiff } from '../lib/basis-diff'

/**
 * What the reading changes in the shown month (budget rework W3c): under the reading bar, one sentence — «По периоду
 * доход на 126 $ меньше, траты на 51 $ меньше, чем по дате денег» — and how many operations belong to other
 * months — or that both readings agree. Rows whose sum differs carry the other reading's sum themselves. The count
 * of operations is a link: it opens exactly those operations in the page's panel (W3d).
 */
const props = defineProps<{ diff: BasisDiff; other: ReportBasis; currency: string; open: boolean }>()
const emit = defineEmits<{ moved: [] }>()
const { t } = useI18n()
const reading = useReportBasisStore()
const parts = computed(() =>
  (['income', 'spent'] as const).filter((key) => Math.abs(props.diff[key]) >= 0.5).map((key) => ({ key, value: props.diff[key] })),
)
</script>

<template>
  <div class="grid min-w-0 justify-items-start" data-basis-note :data-basis="reading.basis">
    <p class="text-sm text-muted-foreground" data-basis-text>
      <span class="font-medium text-foreground">{{ t(`reportBasis.${reading.basis}`) }}</span>
      <template v-for="(part, index) in parts" :key="part.key">
        <template v-if="index">,</template>
        {{ ' ' }}<i18n-t :keypath="part.value > 0 ? 'reportBasis.note.more' : 'reportBasis.note.less'" tag="span" class="whitespace-nowrap" :data-basis-delta="part.key">
          <template #what>{{ t(`reportBasis.note.${part.key}`) }}</template>
          <template #amount>
            <span class="font-medium text-foreground tabular-nums"><Money :amount="Math.abs(part.value)" :currency="props.currency" :decimals="0" /></span>
          </template>
        </i18n-t>
      </template>
      <template v-if="!parts.length">{{ ' ' }}{{ t('reportBasis.note.rows') }}</template>{{ t('reportBasis.note.than', { basis: t(`reportBasis.short.${props.other}`) }) }}
    </p>
    <Button
      v-if="props.diff.moved.length"
      variant="link"
      class="max-w-full gap-1 px-0 text-left whitespace-normal underline decoration-dotted"
      :aria-pressed="props.open"
      :data-basis-moved="props.diff.moved.length"
      data-tour="basis-moved"
      @click="emit('moved')"
    >
      {{ t('reportBasis.note.moved', props.diff.moved.length) }}
      <ChevronRight class="size-4 shrink-0" aria-hidden="true" />
    </Button>
  </div>
</template>
