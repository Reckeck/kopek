<script setup lang="ts">
import { computed } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'
import {
  HomeAccounts,
  HomeBudgetHero,
  HomeFirstRun,
  HomeForecast,
  HomeOffline,
  HomeRecent,
  HomeSummary,
  HomeTodo,
  HomeUpcoming,
  HomeWhere,
  useHome,
} from '@/widgets/home'

/**
 * Home (boards 459404 desktop, 460443 phone). A desktop reads in one column (owner, 27.11; over the board's two):
 * the four figures, what needs action (to do, the next 7 days), the main lists (accounts, recent operations), then the
 * secondary (where the money went, the 30-day forecast). The phone stacks them in its own order.
 */
const home = useHome()
const isPhone = useIsPhone()
/** No account yet: the four first steps instead of the figures (boards 398893, 1047105). */
const firstRun = computed(() => !!home.tree.data.value && home.accounts.value.length === 0)
</script>

<template>
  <PageColumn v-if="firstRun" data-home="first-run">
    <HomeOffline />
    <HomeFirstRun :home="home" />
  </PageColumn>
  <div v-else-if="isPhone" class="grid gap-4" data-home="phone">
    <HomeOffline />
    <HomeBudgetHero :home="home" />
    <HomeAccounts :home="home" />
    <HomeTodo :home="home" />
    <HomeRecent :home="home" data-tour="home-changes" />
    <HomeUpcoming :home="home" />
    <HomeWhere :home="home" />
    <HomeForecast :home="home" />
  </div>
  <PageColumn v-else data-home="desktop">
    <HomeOffline />
    <HomeSummary :home="home" />
    <HomeTodo :home="home" />
    <HomeUpcoming :home="home" />
    <HomeAccounts :home="home" />
    <HomeRecent :home="home" data-tour="home-changes" />
    <HomeWhere :home="home" />
    <HomeForecast :home="home" />
  </PageColumn>
</template>
