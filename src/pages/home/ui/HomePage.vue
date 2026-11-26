<script setup lang="ts">
import { computed } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'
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
 * Home (boards 459404 desktop, 460443 phone): four figures over two equal columns — what to do, the week,
 * where the money went | accounts, recent operations, the 30-day forecast. The phone stacks them in its own order.
 */
const home = useHome()
const isPhone = useIsPhone()
/** No account yet: the four first steps instead of the figures (boards 398893, 1047105). */
const firstRun = computed(() => !!home.tree.data.value && home.accounts.value.length === 0)
</script>

<template>
  <div v-if="firstRun" class="grid gap-4 lg:gap-6" data-home="first-run">
    <HomeOffline />
    <HomeFirstRun :home="home" />
  </div>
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
  <div v-else class="grid gap-6" data-home="desktop">
    <HomeOffline />
    <HomeSummary :home="home" />
    <div class="grid items-start gap-6 lg:grid-cols-2">
      <div class="grid gap-6">
        <HomeTodo :home="home" />
        <HomeUpcoming :home="home" />
        <HomeWhere :home="home" />
      </div>
      <div class="grid gap-6">
        <HomeAccounts :home="home" />
        <HomeRecent :home="home" data-tour="home-changes" />
        <HomeForecast :home="home" />
      </div>
    </div>
  </div>
</template>
