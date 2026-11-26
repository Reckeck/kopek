<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'
import {
  HomeAccounts,
  HomeBudgetHero,
  HomeForecast,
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
</script>

<template>
  <div v-if="isPhone" class="grid gap-3" data-home="phone">
    <HomeBudgetHero :home="home" />
    <HomeAccounts :home="home" />
    <HomeTodo :home="home" />
    <HomeRecent :home="home" data-tour="home-changes" />
    <HomeUpcoming :home="home" />
    <HomeWhere :home="home" />
    <HomeForecast :home="home" />
  </div>
  <div v-else class="grid gap-4" data-home="desktop">
    <HomeSummary :home="home" />
    <div class="grid items-start gap-4 lg:grid-cols-2">
      <div class="grid gap-4">
        <HomeTodo :home="home" />
        <HomeUpcoming :home="home" />
        <HomeWhere :home="home" />
      </div>
      <div class="grid gap-4">
        <HomeAccounts :home="home" />
        <HomeRecent :home="home" data-tour="home-changes" />
        <HomeForecast :home="home" />
      </div>
    </div>
  </div>
</template>
