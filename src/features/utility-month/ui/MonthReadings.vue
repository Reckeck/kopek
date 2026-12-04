<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight } from 'lucide-vue-next'

import { formatQuantity } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'

import type { MeterField } from '../lib/meter-fields'

/** «было → сейчас» of one meter, a line per zone of a day/night one (mockup U3); «было» is the previous reading. */
const props = defineProps<{
  fields: MeterField[]
  values: Record<string, string>
  errors: Record<string, string | null | undefined>
  /** The first field takes the focus (the sheet opened from «Показания»). */
  focus?: boolean
}>()
const emit = defineEmits<{ input: [key: string, value: string] }>()
const { t } = useI18n()
const focusAttrs = (index: number) => (props.focus && index === 0 ? { autofocus: true } : {})
const zoneName = (zone: string | null) => (zone ? t(`utilityMonth.zone.${zone}`, zone) : "")
/** A day/night meter keeps a zone column; one «было / сейчас» head serves every line. */
const zoned = computed(() => props.fields.some((field) => field.zone))
</script>

<template>
  <div class="grid items-center gap-x-1.5 gap-y-1" :class="zoned ? 'grid-cols-[3rem_1fr_auto_1fr]' : 'grid-cols-[1fr_auto_1fr]'">
    <span v-if="zoned" aria-hidden="true" />
    <small class="text-2xs text-muted-foreground" aria-hidden="true">{{ t('utilityMonth.was') }}</small>
    <span aria-hidden="true" />
    <small class="text-2xs text-muted-foreground" aria-hidden="true">{{ t('utilityMonth.now') }}</small>
    <template v-for="(field, index) in props.fields" :key="field.key">
      <span v-if="zoned" class="truncate text-xs text-muted-foreground" data-reading-zone>{{ zoneName(field.zone) }}</span>
      <span class="flex h-11 min-w-0 items-center rounded-lg border border-border px-3 tabular-nums" data-reading-was>
        {{ field.previous === null ? '—' : formatQuantity(field.previous, 3) }}
      </span>
      <ArrowRight class="size-4 text-muted-foreground" aria-hidden="true" />
      <AmountInput
        :id="`month-reading-${field.key}`"
        :model-value="props.values[field.key] ?? ''"
        :calculator="false"
        :aria-label="`${field.item.name}${field.zone ? `: ${zoneName(field.zone)}` : ''}, ${t('utilityMonth.now')}`"
        :aria-invalid="props.errors[field.key] ? true : undefined"
        class="h-11 min-w-0 [&_input]:text-base"
        v-bind="focusAttrs(index)"
        data-reading-input
        @update:model-value="emit('input', field.key, String($event))"
      />
      <p
        v-if="props.errors[field.key]"
        class="text-xs text-destructive"
        :class="zoned ? 'col-start-2 col-span-3' : 'col-span-3'"
        role="alert"
        data-invalid
      >
        {{ props.errors[field.key] }}
      </p>
    </template>
  </div>
</template>
