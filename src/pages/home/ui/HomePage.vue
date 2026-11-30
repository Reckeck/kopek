<script setup lang="ts">
import { type Component, computed } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'
import {
  type HomeBlock,
  HomeAccounts,
  HomeBudgetHero,
  HomeCustomize,
  HomeFirstRun,
  HomeForecast,
  HomeOffline,
  HomeRecent,
  HomeSummary,
  HomeTodo,
  HomeUpcoming,
  HomeWhere,
  useHome,
  useHomeLayout,
} from '@/widgets/home'

/**
 * Home (boards 459404 desktop, 460443 phone). A desktop reads in one column (owner, 27.11; over the board's two):
 * the four figures, what needs action (to do, the next 7 days), the main lists (accounts, recent operations), then the
 * secondary (where the money went, the 30-day forecast). The phone stacks them in its own order. «Настроить» shows,
 * hides and orders the drawn blocks (spec A, 04 Home).
 */
const home = useHome()
const isPhone = useIsPhone()
const layout = useHomeLayout()
/** No account yet: the four first steps instead of the figures (boards 398893, 1047105). */
const firstRun = computed(() => !!home.tree.data.value && home.accounts.value.length === 0)
const BLOCKS = computed<Record<HomeBlock, Component>>(() => ({
  figures: isPhone.value ? HomeBudgetHero : HomeSummary,
  todo: HomeTodo,
  upcoming: HomeUpcoming,
  accounts: HomeAccounts,
  recent: HomeRecent,
  where: HomeWhere,
  forecast: HomeForecast,
}))
</script>

<template>
  <PageColumn v-if="firstRun" data-home="first-run">
    <HomeOffline />
    <HomeFirstRun :home="home" />
  </PageColumn>
  <component :is="isPhone ? 'div' : PageColumn" v-else :class="isPhone && 'grid gap-4'" :data-home="isPhone ? 'phone' : 'desktop'">
    <HomeOffline />
    <HomeCustomize />
    <component
      :is="BLOCKS[block]"
      v-for="block in layout.shown.value"
      :key="block"
      :home="home"
      :data-home-block="block"
    />
  </component>
</template>
