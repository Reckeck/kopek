<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'

import { usePaceView } from './model/use-pace-view'
import PaceDays from './ui/pace/PaceDays.vue'
import PaceHero from './ui/pace/PaceHero.vue'
import PaceScenarios from './ui/pace/PaceScenarios.vue'

/**
 * «Темп месяца» (phone 475205, desktop 996696), from the month's summary: the pool burning down to the month's end,
 * three ways to spend the rest, and the month's days as a heat map. One reading column (owner, 27.11): the desktop
 * reads hero → days → scenarios (one-column audit); the phone keeps its board's hero → scenarios → days.
 */
const isPhone = useIsPhone()
const view = usePaceView()
</script>

<template>
  <PageColumn data-money-pace>
    <PaceHero :view="view" />
    <PaceScenarios v-if="isPhone" :view="view" />
    <PaceDays :view="view" />
    <PaceScenarios v-if="!isPhone" :view="view" />
  </PageColumn>
</template>
