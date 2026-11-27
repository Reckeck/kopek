<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'

import { usePaceView } from './model/use-pace-view'
import PaceDays from './ui/pace/PaceDays.vue'
import PaceHero from './ui/pace/PaceHero.vue'
import PaceScenarios from './ui/pace/PaceScenarios.vue'

/**
 * «Темп месяца» (phone 475205, desktop 996696), from the month's summary: the pool burning down to the month's end,
 * three ways to spend the rest, and the month's days as a heat map. The desktop puts the chart beside the other two.
 */
const isPhone = useIsPhone()
const view = usePaceView()
</script>

<template>
  <div v-if="isPhone" class="grid grid-cols-1 gap-4" data-money-pace>
    <PaceHero :view="view" />
    <PaceScenarios :view="view" />
    <PaceDays :view="view" />
  </div>
  <div v-else class="grid grid-cols-2 items-start gap-6" data-money-pace>
    <PaceHero :view="view" />
    <div class="grid min-w-0 gap-6">
      <PaceScenarios :view="view" />
      <PaceDays :view="view" />
    </div>
  </div>
</template>
