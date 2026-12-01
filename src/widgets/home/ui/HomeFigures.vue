<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'

import type { HomeData } from '../model/use-home'
import HomeBudgetHero from './HomeBudgetHero.vue'
import HomeSummary from './HomeSummary.vue'
import HomeTaxNote from './HomeTaxNote.vue'

/** The figures block of Home: the hero on a phone, the four figures on a desktop, and the tax reserve line under them. */
defineProps<{ home: HomeData }>()
const phone = useIsPhone()
</script>

<template>
  <div class="grid gap-4">
    <HomeBudgetHero v-if="phone" :home="home" />
    <HomeSummary v-else :home="home" />
    <HomeTaxNote />
  </div>
</template>
