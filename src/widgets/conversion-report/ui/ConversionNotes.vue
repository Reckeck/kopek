<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

import type { ConversionNote } from '../lib/conversion-figures'

/**
 * What the report leaves out of its sums, in plain words and only the lines that apply. The estimated charges lead to
 * their rows (the list holds them after the measured ones).
 */
defineProps<{ notes: ConversionNote[] }>()
const emit = defineEmits<{ showEstimated: [] }>()
const { t } = useI18n()
</script>

<template>
  <Alert v-if="notes.length" variant="warning" data-conversion-notes>
    <div class="col-start-2 grid min-w-0 gap-1">
    <p class="text-xs font-medium">{{ t('conversion.notes.title') }}</p>
    <ul class="grid gap-1.5 pt-1">
      <li v-for="note in notes" :key="note.kind" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1" :data-conversion-note="note.kind">
        <template v-if="note.kind === 'estimated'">
          <span>{{ t('conversion.notes.estimated', { count: note.count }, note.count) }}</span>
          <Button type="button" variant="outline" size="sm" data-conversion-show-estimated @click="emit('showEstimated')">{{ t('conversion.notes.show') }}</Button>
        </template>
        <span v-else-if="note.kind === 'noRate'">{{ t('conversion.notes.noRate', { count: note.count }, note.count) }}</span>
        <i18n-t v-else-if="note.kind === 'apart'" keypath="conversion.notes.apart" tag="span">
          <template #amount><Money :amount="note.amount" :currency="note.currency" :convert="false" /></template>
        </i18n-t>
        <span v-else-if="note.kind === 'unrated'">{{ t('conversion.notes.unrated', { count: note.count }, note.count) }}</span>
        <span v-else>{{ t('conversion.notes.unconverted', { count: note.count, currency: note.currency.toUpperCase() }, note.count) }}</span>
      </li>
    </ul>
    </div>
  </Alert>
</template>
