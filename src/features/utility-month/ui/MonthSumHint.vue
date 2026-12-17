<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { fromSumIssueText } from '@/shared/lib/from-sum-issue'
import { fromSumHintText } from '../lib/meter-sum'

/**
 * Under a meter row whose amount is typed and reading is not: «≈ 13,33 м³ · показание 1 113,33», or why it cannot be
 * counted. The line keeps its height, so the answer coming in moves nothing.
 */
const props = defineProps<{ preview: UtilityFromSumPreview | undefined; unit: string; multiZone: boolean }>()
const { t, locale } = useI18n()
const text = computed(() => {
  if (props.multiZone) return t('utilityMonth.fromSum.issue.zones')
  const { preview } = props
  if (!preview) return ''
  return preview.issue ? fromSumIssueText(preview.issue, t, locale.value) : fromSumHintText(preview, props.unit, t)
})
</script>

<template>
  <p class="min-h-5 text-sm tabular-nums" :class="props.preview?.issue || props.multiZone ? 'text-muted-foreground' : 'text-foreground'" data-month-sum-hint>
    {{ text }}
  </p>
</template>
