<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'

import PlanGoals from './ui/plan/PlanGoals.vue'
import PlanLimits from './ui/plan/PlanLimits.vue'
import PlanMenu from './ui/plan/PlanMenu.vue'
import PlanRegular from './ui/plan/PlanRegular.vue'
import BudgetSwitch from './ui/BudgetSwitch.vue'

/**
 * The Budget plan (desktop 439865, phone 439483): the monthly limits on the left, the regular payments and the goals
 * on the right; the phone draws only the regular payments and the goals (its limits open from «⋯» and from the
 * month's «Лимиты ›»). Everything else the plan does sits in «⋯» next to the switch.
 */
const isPhone = useIsPhone()
</script>

<template>
  <div class="grid grid-cols-1 gap-4 md:gap-6">
    <div class="flex items-center gap-1 md:gap-2">
      <BudgetSwitch class="min-w-0 flex-1" dense data-tour="section-tabs" />
      <PlanMenu />
    </div>
    <template v-if="isPhone">
      <PlanRegular />
      <PlanGoals />
    </template>
    <div v-else class="grid grid-cols-2 items-start gap-6">
      <PlanLimits />
      <div class="grid gap-6">
        <PlanRegular />
        <PlanGoals />
      </div>
    </div>
  </div>
</template>
