<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { sourceValueText } from '@/entities/data-source'
import { formatAsOf, formatQuantity } from '@/shared/lib/format'

/**
 * «Сейчас» (boards 1032831, 478711): the value the source holds, when it came and the one before it.
 * A «Проверить» just made shows its value instead, marked as not saved yet.
 */
const props = defineProps<{ source: DataSource | null; tested: Extracted | null; testError: string | null }>()
const { t } = useI18n()

const testedText = computed(() => {
  const result = props.tested
  if (!result) return null
  const number = result.number ?? result.series.at(-1)?.value
  return number ? formatQuantity(number) : (result.text ?? t('sources.testEmpty'))
})
const value = computed(() => testedText.value ?? sourceValueText(props.source?.last ?? null) ?? '—')
const line = computed(() => {
  if (props.testError) return props.testError
  if (testedText.value) return t('sources.editor.tested')
  const source = props.source
  if (!source?.checked_at) return t('sources.neverChecked')
  const previous = source.history.length > 1 ? sourceValueText(source.history[source.history.length - 2]) : null
  const when = t('sources.editor.got', { when: formatAsOf(source.checked_at) })
  return previous ? `${when} · ${t('sources.editor.previous', { value: previous })}` : when
})
</script>

<template>
  <div class="grid gap-1 rounded-xl bg-success-soft p-4" aria-live="polite" data-source-now>
    <p class="text-sm text-muted-foreground">{{ t('sources.editor.now') }}</p>
    <p class="text-3xl font-semibold tabular-nums">{{ value }}</p>
    <p class="text-sm" :class="props.testError ? 'text-destructive' : 'text-muted-foreground'">{{ line }}</p>
  </div>
</template>
