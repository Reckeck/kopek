<script setup lang="ts">
import { type Component, computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'
import { TxCardHost } from '@/widgets/tx-card'

import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'
import { Skeleton } from '@/shared/ui/skeleton'
import {
  type HomeBlock,
  HomeAccounts,
  HomeCustomize,
  HomeFigures,
  HomeFirstRun,
  HomeForecast,
  HomeOffline,
  HomeTaxes,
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
const { t } = useI18n()
const home = useHome()
const isPhone = useIsPhone()
const layout = useHomeLayout()
/** No account yet: the four first steps instead of the figures (boards 398893, 1047105). */
const firstRun = computed(() => !!home.tree.data.value && home.accounts.value.length === 0)
const BLOCKS = computed<Record<Exclude<HomeBlock, 'recent'>, Component>>(() => ({
  figures: HomeFigures,
  todo: HomeTodo,
  taxes: HomeTaxes,
  upcoming: HomeUpcoming,
  accounts: HomeAccounts,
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
    <template v-for="block in layout.shown.value" :key="block">
      <Skeleton v-if="layout.pending(block)" class="h-48 w-full rounded-xl" :data-home-block="block" data-home-pending />
      <!-- «Недавние операции» (board 459404): the operations feed over the whole journal. -->
      <OperationsFeed
        v-else-if="block === 'recent'"
        :title="t('homeScreen.recent.title')"
        :filters="['period', 'category', 'account', 'search']"
        density="default"
        :dated="false"
        :empty-title="t('homeScreen.recent.empty')"
        data-home-card="recent"
        data-tour="home-changes"
        :data-home-block="block"
      />
      <component :is="BLOCKS[block]" v-else :home="home" :data-home-block="block" />
    </template>
    <template v-if="!isPhone" #panel><TxCardHost /></template>
  </component>
</template>
