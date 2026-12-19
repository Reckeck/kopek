<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'
import { Label } from '@/shared/ui/label'
import { Switch } from '@/shared/ui/switch'

import type { RegularMode } from '../../lib/regular-payment'

/** How a regular payment is booked (boards 482064, 1029000): by itself, after a «да», or only a reminder; the sum differs or not. */
const mode = defineModel<RegularMode>('mode', { required: true })
const varies = defineModel<boolean>('varies', { required: true })
const { t } = useI18n()
const MODES: RegularMode[] = ['self', 'asks', 'remind']
const ROW = 'flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2.5'

function pick(value: string | null) {
  const next = MODES.find((entry) => entry === value)
  if (next) mode.value = next
}
</script>

<template>
  <div class="grid" data-regular-mode>
    <ChoiceCards :model-value="mode" stacked class="pb-2" :label="t('regularPayment.mode')" @update:model-value="pick">
      <ChoiceCard
        v-for="entry in MODES"
        :id="`regular-mode-${entry}`"
        :key="entry"
        :value="entry"
        variant="option"
        :title="t(`regularPayment.modes.${entry}`)"
        :description="entry === 'asks' ? t('regularPayment.asksHint') : undefined"
      />
    </ChoiceCards>
    <Label for="regular-varies" :class="ROW">
      <span class="grid gap-0.5">
        <span class="text-base font-medium">{{ t('regularPayment.varies') }}</span>
        <span class="text-sm font-normal text-muted-foreground">{{ t('regularPayment.variesHint') }}</span>
      </span>
      <Switch id="regular-varies" v-model="varies" :disabled="mode === 'remind'" />
    </Label>
  </div>
</template>
