<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'
import { Switch } from '@/shared/ui/switch'

import type { RegularMode } from '../../lib/regular-payment'

/** How a regular payment is booked (boards 482064, 1029000): by itself, after a «да», or only a reminder; the sum differs or not. */
const mode = defineModel<RegularMode>('mode', { required: true })
const varies = defineModel<boolean>('varies', { required: true })
const { t } = useI18n()
const MODES: RegularMode[] = ['self', 'asks', 'remind']
const LAST_ROW = 'flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2.5'
const ROW = `${LAST_ROW} border-b border-border`
</script>

<template>
  <div class="grid" data-regular-mode>
    <RadioGroup v-model="mode" class="grid gap-0" :aria-label="t('regularPayment.mode')">
      <Label v-for="entry in MODES" :key="entry" :for="`regular-mode-${entry}`" :class="ROW">
        <span class="grid gap-0.5">
          <span class="text-base font-medium">{{ t(`regularPayment.modes.${entry}`) }}</span>
          <span v-if="entry === 'asks'" class="text-sm font-normal text-muted-foreground">{{ t('regularPayment.asksHint') }}</span>
        </span>
        <RadioGroupItem :id="`regular-mode-${entry}`" :value="entry" class="size-6" />
      </Label>
    </RadioGroup>
    <Label for="regular-varies" :class="LAST_ROW">
      <span class="grid gap-0.5">
        <span class="text-base font-medium">{{ t('regularPayment.varies') }}</span>
        <span class="text-sm font-normal text-muted-foreground">{{ t('regularPayment.variesHint') }}</span>
      </span>
      <Switch id="regular-varies" v-model="varies" :disabled="mode === 'remind'" />
    </Label>
  </div>
</template>
