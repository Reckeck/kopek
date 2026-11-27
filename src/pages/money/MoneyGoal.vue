<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { GoalDelete } from '@/features/goal-delete'
import { GoalDialog, GoalTopUpDialog, useGoalPause } from '@/features/goal-edit'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { useGoalView } from './model/use-goal-view'
import GoalActions from './ui/goal/GoalActions.vue'
import GoalEditFiller from './ui/goal/GoalEditFiller.vue'
import GoalForecast from './ui/goal/GoalForecast.vue'
import GoalHero from './ui/goal/GoalHero.vue'
import GoalHistory from './ui/goal/GoalHistory.vue'

/**
 * A goal (phone 529264, desktop 995356), from «Бюджет › План › Цели» and every link to a goal: the card with the
 * projection, the pills, «Прогноз», «История» and the quiet delete. The desktop puts the card and the pills on the left,
 * the forecast, the history and the delete on the right. Deleting goes back to the plan with «Отменить» in its toast.
 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const view = useGoalView(() => String(route.params.id ?? ''))
const entry = view.entry
const editOpen = ref(false)
const topUpOpen = ref(false)
const pause = useGoalPause()
const canTopUp = computed(() => Boolean(view.store.value && entry.value?.goal.active))
const deleted = () => void router.replace({ name: 'money-plan' })
</script>

<template>
  <div v-if="entry" class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6" data-money-goal>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <GoalHero :view="view" />
      <GoalActions
        :active="entry.goal.active"
        :can-top-up="canTopUp"
        :pausing="pause.isPending.value"
        @top-up="topUpOpen = true"
        @pause="pause.mutate(entry.goal)"
        @edit="editOpen = true"
      />
    </div>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <GoalForecast :view="view" />
      <GoalHistory :view="view" />
      <GoalDelete
        quiet
        :progress="entry"
        :wallet="view.storeName.value"
        :filler="view.filler.value?.label ?? null"
        :label="t('goalScreen.delete')"
        class="h-11 w-full text-sm font-medium whitespace-normal"
        @deleted="deleted"
      />
    </div>
    <GoalDialog v-model:open="editOpen" :goal="entry.goal" :saved="entry.saved">
      <template #extras><GoalEditFiller :filler="view.filler.value" /></template>
    </GoalDialog>
    <GoalTopUpDialog v-if="view.store.value" v-model:open="topUpOpen" :goal="entry.goal" :store-id="view.store.value" />
  </div>
  <div v-else-if="view.progress.isPending.value" class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6" data-money-goal-loading>
    <Skeleton class="h-120 rounded-xl" />
    <Skeleton class="h-48 rounded-xl" />
  </div>
  <SectionState v-else-if="view.progress.error.value" :error="view.progress.error.value" @retry="view.progress.refetch()" />
  <EmptyState v-else :title="t('goalScreen.missing')" :description="t('goalScreen.missingHint')">
    <Button as-child variant="outline"><RouterLink :to="{ name: 'money-plan' }">{{ t('goalScreen.toPlan') }}</RouterLink></Button>
  </EmptyState>
</template>
