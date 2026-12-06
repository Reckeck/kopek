<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'

/**
 * Q2b: how far a category is from its usual spending to the same day — a bar to the right of the middle (more than
 * usual) or to the left (less), with the signed amount in words, so colour is never the only cue. `bar: false` (a
 * phone) leaves the signed amount alone.
 */
const props = withDefaults(defineProps<{ value: number; scale: number; currency: string; bar?: boolean }>(), { bar: true })
const { t } = useI18n()
const share = computed(() => (props.scale > 0 ? Math.min(100, (Math.abs(props.value) / props.scale) * 100) : 0))
const more = computed(() => props.value > 0)
const even = computed(() => Math.abs(props.value) < 1)
</script>

<template>
  <div class="grid min-w-0 gap-0.5" data-flow-deviation>
    <div v-if="props.bar" class="relative grid h-1.5 grid-cols-2" aria-hidden="true">
      <div class="flex justify-end overflow-hidden rounded-l-full bg-muted">
        <span v-if="!more" class="h-full rounded-l-full bg-success" :style="{ width: `${share}%` }" />
      </div>
      <div class="flex overflow-hidden rounded-r-full bg-muted">
        <span v-if="more" class="h-full rounded-r-full bg-destructive" :style="{ width: `${share}%` }" />
      </div>
      <span class="absolute inset-y-[-2px] left-1/2 w-px bg-strong" />
    </div>
    <p class="truncate text-xs" :class="even ? 'text-muted-foreground' : more ? 'text-destructive' : 'text-success'">
      <template v-if="even">{{ t('monthFlow.dev.even') }}</template>
      <i18n-t v-else :keypath="more ? 'monthFlow.dev.more' : 'monthFlow.dev.less'" tag="span">
        <template #amount><Money :amount="Math.abs(props.value)" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
    </p>
  </div>
</template>
